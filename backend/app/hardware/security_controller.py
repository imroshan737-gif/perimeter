"""Security Controller for PERIMETER intrusion detection system."""

import threading
import time
import asyncio
from datetime import datetime, timezone
from typing import Optional, Callable, List
from dataclasses import dataclass, field
from enum import Enum

from app.hardware.virtual_gpio import gpio
from app.hardware.pir_sensor import pir_sensor, MotionEvent
from app.hardware.led import green_led, red_led
from app.hardware.buzzer import buzzer, BuzzerPattern
from app.db.database import get_db_connection
from app.models.events import SecurityEvent
from app.api.websocket import broadcast_hardware_event


class SecurityState(Enum):
    """Security system states."""
    DISARMED = "disarmed"
    ARMING = "arming"          # Entry delay
    ARMED = "armed"
    ALARM = "alarm"            # Intrusion detected
    EXIT_DELAY = "exit_delay"  # Exit delay after arming


@dataclass
class IntrusionEvent:
    """Intrusion event with full details."""
    id: Optional[int] = None
    timestamp: str = ""
    pin: int = 0
    event_type: str = "intrusion"
    state: int = 1
    details: str = ""
    acknowledged: bool = False


class SecurityController:
    """
    Main security controller for PERIMETER.

    Manages system states (ARM/DISARM), intrusion detection,
    hardware alerts, event logging, and cooldown logic.
    """

    # Configuration constants
    ENTRY_DELAY_SECONDS = 10      # Time to disarm after entry
    EXIT_DELAY_SECONDS = 15       # Time to exit after arming
    ALARM_DURATION_SECONDS = 60   # How long alarm sounds
    COOLDOWN_SECONDS = 30         # Cooldown between intrusion events

    def __init__(self):
        self._state = SecurityState.DISARMED
        self._lock = threading.RLock()
        self._state_change_callbacks: List[Callable[[SecurityState], None]] = []
        self._intrusion_callbacks: List[Callable[[IntrusionEvent], None]] = []

        # Cooldown tracking
        self._last_intrusion_time: float = 0
        self._alarm_active = False
        self._alarm_thread: Optional[threading.Thread] = None
        self._stop_alarm = threading.Event()
        self._delay_thread: Optional[threading.Thread] = None
        self._stop_delay = threading.Event()

        # Setup PIR sensor callback
        pir_sensor.set_callback(self._on_motion_event)

    def add_state_change_callback(self, callback: Callable[[SecurityState], None]) -> None:
        """Add callback for state changes."""
        with self._lock:
            self._state_change_callbacks.append(callback)

    def remove_state_change_callback(self, callback: Callable[[SecurityState], None]) -> None:
        """Remove state change callback."""
        with self._lock:
            if callback in self._state_change_callbacks:
                self._state_change_callbacks.remove(callback)

    def add_intrusion_callback(self, callback: Callable[[IntrusionEvent], None]) -> None:
        """Add callback for intrusion events."""
        with self._lock:
            self._intrusion_callbacks.append(callback)

    def _notify_state_change(self, new_state: SecurityState) -> None:
        """Notify all state change callbacks."""
        for callback in self._state_change_callbacks:
            try:
                callback(new_state)
            except Exception:
                pass
        # WebSocket broadcast is handled asynchronously by the API layer

    def _notify_intrusion(self, event: IntrusionEvent) -> None:
        """Notify all intrusion callbacks."""
        for callback in self._intrusion_callbacks:
            try:
                callback(event)
            except Exception:
                pass
        # WebSocket broadcast is handled asynchronously by the API layer

    def _on_motion_event(self, event: MotionEvent) -> None:
        """Handle motion events from PIR sensor."""
        if event.state == 1:  # Motion detected
            self._handle_motion_detected(event)
        else:  # Motion ended
            self._handle_motion_ended(event)

    def _handle_motion_detected(self, event: MotionEvent) -> None:
        """Process motion detection based on current state."""
        with self._lock:
            current_state = self._state

        if current_state == SecurityState.ARMED:
            # Check cooldown
            current_time = time.time()
            if current_time - self._last_intrusion_time < self.COOLDOWN_SECONDS:
                # Still in cooldown, ignore this motion
                return

            # Trigger intrusion!
            self._trigger_intrusion(event)

        elif current_state == SecurityState.ENTRY_DELAY:
            # Motion during entry delay - trigger alarm immediately
            self._trigger_intrusion(event)

        elif current_state == SecurityState.EXIT_DELAY:
            # Motion during exit delay - could be user leaving, ignore
            pass

        # In DISARMED or ALARM state, motion is logged but doesn't trigger new alarms

    def _handle_motion_ended(self, event: MotionEvent) -> None:
        """Process motion end event."""
        # Log motion end if needed
        pass

    def _trigger_intrusion(self, motion_event: MotionEvent) -> None:
        """Trigger intrusion alarm and logging."""
        with self._lock:
            if self._state == SecurityState.ALARM:
                return  # Already in alarm state

            self._state = SecurityState.ALARM
            self._last_intrusion_time = time.time()
            self._alarm_active = True

        # Create intrusion event
        intrusion_event = IntrusionEvent(
            timestamp=motion_event.timestamp,
            pin=motion_event.pin,
            event_type="intrusion",
            state=1,
            details=f"Motion detected on pin {motion_event.pin} while armed"
        )

        # Save to database
        event_id = self._save_event(intrusion_event)
        intrusion_event.id = event_id

        # Activate hardware alerts
        self._activate_alarm_hardware()

        # Notify callbacks
        self._notify_state_change(SecurityState.ALARM)
        self._notify_intrusion(intrusion_event)

        # Start alarm duration timer
        self._start_alarm_timer()

    def _activate_alarm_hardware(self) -> None:
        """Activate all alarm hardware (red LED, buzzer)."""
        red_led.blink(interval=0.2)  # Fast blink for alarm
        buzzer.play_pattern(BuzzerPattern.ALERT)
        green_led.off()  # Turn off green (armed) indicator
        self._broadcast_hardware_state()

    def _deactivate_alarm_hardware(self) -> None:
        """Deactivate all alarm hardware."""
        red_led.off()
        buzzer.off()
        # Green LED will be controlled by state
        self._broadcast_hardware_state()

    def _broadcast_hardware_state(self) -> None:
        """Broadcast current hardware state via WebSocket."""
        # WebSocket broadcast is handled asynchronously by the API layer
        pass

    def _start_alarm_timer(self) -> None:
        """Start timer to auto-stop alarm after duration."""
        self._stop_alarm.clear()

        def alarm_timer():
            time.sleep(self.ALARM_DURATION_SECONDS)
            with self._lock:
                if self._alarm_active and not self._stop_alarm.is_set():
                    self._stop_alarm.set()
                    # Auto-disarm after alarm duration
                    self.disarm(silent=True)

        self._alarm_thread = threading.Thread(target=alarm_timer, daemon=True)
        self._alarm_thread.start()

    def arm(self, immediate: bool = False) -> dict:
        """
        Arm the security system.

        Args:
            immediate: If True, arm immediately without exit delay

        Returns:
            Current system state dictionary
        """
        with self._lock:
            if self._state in (SecurityState.ARMED, SecurityState.ALARM):
                return self.get_state()

            if immediate:
                self._state = SecurityState.ARMED
                self._notify_state_change(SecurityState.ARMED)
            else:
                self._state = SecurityState.EXIT_DELAY
                self._notify_state_change(SecurityState.EXIT_DELAY)

        # Update hardware
        if immediate:
            green_led.on()
        else:
            # Start blinking for exit delay
            green_led.blink(interval=0.5)
        red_led.off()
        buzzer.off()
        self._broadcast_hardware_state()

        if not immediate:
            self._start_exit_delay()

        return self.get_state()

    def _start_exit_delay(self) -> None:
        """Start exit delay countdown."""
        self._stop_delay.clear()

        def exit_delay():
            # Blink green LED during exit delay
            green_led.blink(interval=0.5)

            for remaining in range(self.EXIT_DELAY_SECONDS, 0, -1):
                if self._stop_delay.is_set():
                    green_led.on()  # Solid green when armed
                    return
                time.sleep(1)

            # Exit delay complete - arm the system
            with self._lock:
                if self._state == SecurityState.EXIT_DELAY:
                    self._state = SecurityState.ARMED
                    self._notify_state_change(SecurityState.ARMED)
                    green_led.on()  # Solid green when armed

        self._delay_thread = threading.Thread(target=exit_delay, daemon=True)
        self._delay_thread.start()

    def disarm(self, silent: bool = False) -> dict:
        """
        Disarm the security system.

        Args:
            silent: If True, don't play confirmation chirp

        Returns:
            Current system state dictionary
        """
        with self._lock:
            previous_state = self._state

            # Stop any active timers
            self._stop_delay.set()
            self._stop_alarm.set()
            self._alarm_active = False

            if self._delay_thread and self._delay_thread.is_alive():
                self._delay_thread.join(timeout=1.0)

            if self._alarm_thread and self._alarm_thread.is_alive():
                self._alarm_thread.join(timeout=1.0)

            self._state = SecurityState.DISARMED

        # Update hardware
        green_led.off()
        red_led.off()
        buzzer.off()
        self._broadcast_hardware_state()

        if not silent:
            buzzer.chirp(0.1)  # Confirmation chirp

        self._notify_state_change(SecurityState.DISARMED)

        return self.get_state()

    def trigger_intrusion_test(self) -> dict:
        """
        Manually trigger a test intrusion (for testing).

        Returns:
            Current system state dictionary
        """
        if self._state == SecurityState.ARMED:
            # Create a fake motion event
            fake_event = MotionEvent(
                timestamp=datetime.now(timezone.utc).isoformat(),
                pin=pir_sensor.pin,
                state=1
            )
            self._trigger_intrusion(fake_event)
        return self.get_state()

    def acknowledge_alarm(self) -> dict:
        """
        Acknowledge an active alarm (silences it but keeps system armed).

        Returns:
            Current system state dictionary
        """
        with self._lock:
            if self._state != SecurityState.ALARM:
                return self.get_state()

            self._stop_alarm.set()
            self._alarm_active = False

        self._deactivate_alarm_hardware()

        # Return to armed state
        with self._lock:
            self._state = SecurityState.ARMED

        green_led.on()
        self._broadcast_hardware_state()
        self._notify_state_change(SecurityState.ARMED)

        return self.get_state()

    def get_state(self) -> dict:
        """Get current security system state."""
        with self._lock:
            return {
                "state": self._state.value,
                "armed": self._state in (SecurityState.ARMED, SecurityState.EXIT_DELAY),
                "alarm_active": self._alarm_active,
                "cooldown_remaining": max(0, self.COOLDOWN_SECONDS - (time.time() - self._last_intrusion_time)),
                "hardware": {
                    "green_led": green_led.get_state(),
                    "red_led": red_led.get_state(),
                    "buzzer": buzzer.get_state(),
                    "pir_sensor": pir_sensor.get_state()
                }
            }

    def _save_event(self, event: IntrusionEvent) -> int:
        """Save intrusion event to database."""
        try:
            with get_db_connection() as conn:
                cursor = conn.cursor()
                cursor.execute(
                    """
                    INSERT INTO events (timestamp, pin, event_type, state, details)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (event.timestamp, event.pin, event.event_type, event.state, event.details)
                )
                conn.commit()
                return cursor.lastrowid
        except Exception:
            return 0

    def get_recent_events(self, limit: int = 50) -> List[dict]:
        """Get recent security events from database."""
        try:
            with get_db_connection() as conn:
                cursor = conn.cursor()
                cursor.execute(
                    """
                    SELECT id, timestamp, pin, event_type, state, details
                    FROM events
                    ORDER BY id DESC
                    LIMIT ?
                    """,
                    (limit,)
                )
                rows = cursor.fetchall()
                return [
                    {
                        "id": row["id"],
                        "timestamp": row["timestamp"],
                        "pin": row["pin"],
                        "event_type": row["event_type"],
                        "state": row["state"],
                        "details": row["details"]
                    }
                    for row in rows
                ]
        except Exception:
            return []

    def cleanup(self) -> None:
        """Clean up controller resources."""
        with self._lock:
            self._last_intrusion_time = 0  # Reset cooldown
        self.disarm(silent=True)
        # Ensure callback is registered
        pir_sensor.set_callback(self._on_motion_event)


# Global singleton instance
security_controller = SecurityController()