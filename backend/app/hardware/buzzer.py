"""Buzzer simulation for PERIMETER."""

import threading
import time
from datetime import datetime, timezone
from typing import Optional
from dataclasses import dataclass
from enum import Enum

from app.hardware.virtual_gpio import gpio, PinState


class BuzzerPattern(Enum):
    """Predefined buzzer patterns."""
    CONTINUOUS = "continuous"
    PULSE = "pulse"          # Short beeps
    ALERT = "alert"          # Long-short pattern
    WARNING = "warning"      # Fast pulses
    CHIRP = "chirp"          # Single short beep


@dataclass
class BuzzerState:
    """Current state of the buzzer."""
    is_active: bool = False
    pattern: Optional[BuzzerPattern] = None
    pin: int = 22
    last_changed: Optional[str] = None
    pattern_thread: Optional[threading.Thread] = None


class Buzzer:
    """
    Virtual buzzer/alarm sounder.

    Simulates a buzzer connected to a GPIO output pin.
    Supports various alert patterns.
    """

    # Pattern definitions: (on_time, off_time) in seconds
    PATTERNS = {
        BuzzerPattern.CONTINUOUS: (1.0, 0.0),      # Always on
        BuzzerPattern.PULSE: (0.1, 0.9),           # Short beep every second
        BuzzerPattern.ALERT: (0.5, 0.5),           # Alternating (siren-like)
        BuzzerPattern.WARNING: (0.05, 0.15),       # Fast beeps
        BuzzerPattern.CHIRP: (0.1, 0.0),           # Single short beep
    }

    def __init__(self, pin: int = 22):
        """
        Initialize buzzer.

        Args:
            pin: BCM GPIO pin number (default: 22)
        """
        self.pin = pin
        self._state = BuzzerState(pin=pin)
        self._lock = threading.RLock()
        self._stop_pattern = threading.Event()
        self._setup_pin()

    def _setup_pin(self) -> None:
        """Configure GPIO pin for buzzer output."""
        gpio.setup(self.pin, "out")
        self.off()  # Ensure buzzer starts OFF

    def on(self) -> dict:
        """
        Turn buzzer on continuously.

        Returns:
            Current buzzer state dictionary
        """
        with self._lock:
            self._stop_pattern_internal()
            gpio.output(self.pin, PinState.HIGH.value)
            self._state.is_active = True
            self._state.pattern = BuzzerPattern.CONTINUOUS
            self._state.last_changed = datetime.now(timezone.utc).isoformat()
            return self.get_state()

    def off(self) -> dict:
        """
        Turn buzzer off.

        Returns:
            Current buzzer state dictionary
        """
        with self._lock:
            self._stop_pattern_internal()
            gpio.output(self.pin, PinState.LOW.value)
            self._state.is_active = False
            self._state.pattern = None
            self._state.last_changed = datetime.now(timezone.utc).isoformat()
            return self.get_state()

    def play_pattern(self, pattern: BuzzerPattern) -> dict:
        """
        Play a predefined buzzer pattern.

        Args:
            pattern: BuzzerPattern to play

        Returns:
            Current buzzer state dictionary
        """
        with self._lock:
            if pattern not in self.PATTERNS:
                raise ValueError(f"Unknown pattern: {pattern}")

            self._stop_pattern_internal()

            self._state.is_active = True
            self._state.pattern = pattern
            self._state.last_changed = datetime.now(timezone.utc).isoformat()
            self._stop_pattern.clear()

            on_time, off_time = self.PATTERNS[pattern]

            def pattern_loop():
                if pattern == BuzzerPattern.CHIRP:
                    # Single chirp
                    with self._lock:
                        if not self._state.is_active:
                            return
                    gpio.output(self.pin, PinState.HIGH.value)
                    time.sleep(on_time)
                    with self._lock:
                        if self._state.is_active:
                            gpio.output(self.pin, PinState.LOW.value)
                    self._state.is_active = False
                    self._state.pattern = None
                    return

                # Continuous pattern loop
                while not self._stop_pattern.is_set():
                    with self._lock:
                        if not self._state.is_active:
                            break

                    gpio.output(self.pin, PinState.HIGH.value)
                    if self._stop_pattern.wait(on_time):
                        break

                    with self._lock:
                        if not self._state.is_active:
                            break
                    gpio.output(self.pin, PinState.LOW.value)
                    if self._stop_pattern.wait(off_time):
                        break

                # Ensure off at end
                with self._lock:
                    if self._state.is_active:
                        gpio.output(self.pin, PinState.LOW.value)
                    self._state.is_active = False
                    self._state.pattern = None

            self._state.pattern_thread = threading.Thread(target=pattern_loop, daemon=True)
            self._state.pattern_thread.start()

            return self.get_state()

    def chirp(self, duration: float = 0.1) -> dict:
        """
        Play a single short chirp.

        Args:
            duration: Chirp duration in seconds (default: 0.1s)

        Returns:
            Current buzzer state dictionary
        """
        with self._lock:
            self._stop_pattern_internal()
            self._state.is_active = True
            self._state.pattern = BuzzerPattern.CHIRP
            self._state.last_changed = datetime.now(timezone.utc).isoformat()

            def chirp_thread():
                gpio.output(self.pin, PinState.HIGH.value)
                time.sleep(duration)
                with self._lock:
                    if self._state.is_active:
                        gpio.output(self.pin, PinState.LOW.value)
                    self._state.is_active = False
                    self._state.pattern = None

            self._state.pattern_thread = threading.Thread(target=chirp_thread, daemon=True)
            self._state.pattern_thread.start()

            return self.get_state()

    def stop(self) -> dict:
        """
        Stop any active pattern and turn buzzer off.

        Returns:
            Current buzzer state dictionary
        """
        with self._lock:
            self._stop_pattern_internal()
            gpio.output(self.pin, PinState.LOW.value)
            self._state.is_active = False
            self._state.pattern = None
            self._state.last_changed = datetime.now(timezone.utc).isoformat()
            return self.get_state()

    def _stop_pattern_internal(self) -> None:
        """Internal method to stop pattern (assumes lock is held)."""
        if self._state.is_active and self._state.pattern_thread:
            self._stop_pattern.set()
            if self._state.pattern_thread.is_alive() and self._state.pattern_thread != threading.current_thread():
                self._state.pattern_thread.join(timeout=1.0)
            self._state.pattern_thread = None

    def get_state(self) -> dict:
        """
        Get current buzzer state.

        Returns:
            Dictionary with buzzer state information
        """
        with self._lock:
            # Get GPIO state directly from pin config (pin is OUTPUT)
            pin_config = gpio._pins.get(self.pin)
            gpio_state = pin_config.state.value if pin_config else 0
            return {
                "pin": self.pin,
                "is_active": self._state.is_active,
                "pattern": self._state.pattern.value if self._state.pattern else None,
                "last_changed": self._state.last_changed,
                "gpio_state": gpio_state
            }

    def cleanup(self) -> None:
        """Clean up buzzer resources."""
        with self._lock:
            self._stop_pattern_internal()
            self.off()


# Global singleton instance
buzzer = Buzzer()