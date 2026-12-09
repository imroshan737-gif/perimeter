"""PIR Motion Sensor simulation for PERIMETER."""

import time
import threading
from datetime import datetime, timezone
from typing import Optional, Callable
from dataclasses import dataclass, field

from app.hardware.virtual_gpio import gpio, PinState


@dataclass
class MotionEvent:
    """Represents a motion detection event."""
    timestamp: str
    pin: int
    state: int  # 1 = motion detected, 0 = motion ended
    duration: Optional[float] = None  # seconds of continuous motion


class PIRSensor:
    """
    Virtual PIR (Passive Infrared) Motion Sensor.

    Simulates a PIR sensor connected to a GPIO pin.
    Detects motion and generates events when state changes.
    """

    def __init__(self, pin: int = 4):
        """
        Initialize PIR sensor.

        Args:
            pin: BCM GPIO pin number (default: 4)
        """
        self.pin = pin
        self._motion_detected = False
        self._motion_start_time: Optional[float] = None
        self._lock = threading.RLock()
        self._callback: Optional[Callable[[MotionEvent], None]] = None
        self._simulate_pin_setup()

    def _simulate_pin_setup(self) -> None:
        """Configure the GPIO pin for PIR sensor input."""
        gpio.setup(self.pin, "in", pull_up_down="down")
        gpio.add_event_detect(self.pin, self._on_pin_change)

    def set_callback(self, callback: Callable[[MotionEvent], None]) -> None:
        """
        Set callback for motion events.

        Args:
            callback: Function to call when motion is detected/ended
                     Receives MotionEvent object
        """
        with self._lock:
            self._callback = callback

    def remove_callback(self) -> None:
        """Remove motion event callback."""
        with self._lock:
            self._callback = None

    def _on_pin_change(self, pin: int) -> None:
        """Internal handler for GPIO pin state changes."""
        current_state = gpio.input(pin)
        self._process_state_change(current_state)

    def _process_state_change(self, new_state: int) -> None:
        """Process a state change from the sensor."""
        with self._lock:
            if new_state == 1 and not self._motion_detected:
                # Motion started
                self._motion_detected = True
                self._motion_start_time = time.time()
                event = MotionEvent(
                    timestamp=datetime.now(timezone.utc).isoformat(),
                    pin=self.pin,
                    state=1
                )
                self._notify_callback(event)

            elif new_state == 0 and self._motion_detected:
                # Motion ended
                duration = None
                if self._motion_start_time:
                    duration = time.time() - self._motion_start_time

                self._motion_detected = False
                self._motion_start_time = None

                event = MotionEvent(
                    timestamp=datetime.now(timezone.utc).isoformat(),
                    pin=self.pin,
                    state=0,
                    duration=duration
                )
                self._notify_callback(event)

    def _notify_callback(self, event: MotionEvent) -> None:
        """Notify callback if set."""
        if self._callback:
            try:
                self._callback(event)
            except Exception:
                # Swallow callback exceptions to not break sensor
                pass

    def trigger_motion(self, duration: Optional[float] = None) -> MotionEvent:
        """
        Manually trigger motion detection (for testing/simulation).

        Args:
            duration: Optional duration in seconds to keep motion active.
                     If None, motion stays active until trigger_no_motion() is called.

        Returns:
            MotionEvent for the motion start
        """
        with self._lock:
            # Update GPIO state directly (bypassing callback chain to avoid duplicates)
            gpio._pins[self.pin].state = PinState.HIGH
            # Process state change directly
            self._process_state_change(PinState.HIGH.value)

            # Get the latest event generated
            event = MotionEvent(
                timestamp=datetime.now(timezone.utc).isoformat(),
                pin=self.pin,
                state=1
            )

            if duration is not None:
                # Schedule motion end
                def end_motion():
                    time.sleep(duration)
                    self.trigger_no_motion()

                threading.Thread(target=end_motion, daemon=True).start()

            return event

    def trigger_no_motion(self) -> MotionEvent:
        """
        Manually trigger motion end (for testing/simulation).

        Returns:
            MotionEvent for the motion end
        """
        with self._lock:
            # Capture duration before state change
            duration = None
            if self._motion_start_time:
                duration = time.time() - self._motion_start_time

            # Update GPIO state directly
            gpio._pins[self.pin].state = PinState.LOW
            # Process state change directly
            self._process_state_change(PinState.LOW.value)

            event = MotionEvent(
                timestamp=datetime.now(timezone.utc).isoformat(),
                pin=self.pin,
                state=0,
                duration=duration
            )
            return event

    def is_motion_detected(self) -> bool:
        """Check if motion is currently detected."""
        with self._lock:
            return self._motion_detected

    def get_state(self) -> dict:
        """Get current sensor state."""
        with self._lock:
            return {
                "pin": self.pin,
                "motion_detected": self._motion_detected,
                "gpio_state": gpio.input(self.pin),
                "motion_duration": (
                    time.time() - self._motion_start_time
                    if self._motion_start_time and self._motion_detected
                    else None
                )
            }

    def cleanup(self) -> None:
        """Clean up sensor resources."""
        with self._lock:
            # Don't remove event detect - it's managed by security controller
            self._motion_detected = False
            self._motion_start_time = None
            # Reset GPIO state
            gpio.simulate_input(self.pin, 0)


# Global singleton instance
pir_sensor = PIRSensor()