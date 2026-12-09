"""LED simulation for PERIMETER."""

import threading
from datetime import datetime, timezone
from typing import Optional
from dataclasses import dataclass
from enum import Enum

from app.hardware.virtual_gpio import gpio, PinState


class LEDColor(Enum):
    """LED color enumeration."""
    GREEN = "green"
    RED = "red"


@dataclass
class LEDState:
    """Current state of an LED."""
    is_on: bool = False
    color: LEDColor = LEDColor.GREEN
    pin: int = 17
    last_changed: Optional[str] = None
    blink_active: bool = False
    blink_interval: float = 0.5  # seconds


class LED:
    """
    Virtual LED indicator.

    Simulates an LED connected to a GPIO output pin.
    Supports ON/OFF states and blinking patterns.
    """

    def __init__(self, pin: int, color: LEDColor):
        """
        Initialize LED.

        Args:
            pin: BCM GPIO pin number
            color: LED color (GREEN or RED)
        """
        self.pin = pin
        self.color = color
        self._state = LEDState(color=color, pin=pin)
        self._lock = threading.RLock()
        self._blink_thread: Optional[threading.Thread] = None
        self._stop_blink = threading.Event()
        self._setup_pin()

    def _setup_pin(self) -> None:
        """Configure GPIO pin for LED output."""
        gpio.setup(self.pin, "out")
        self.off()  # Ensure LED starts OFF

    def on(self) -> dict:
        """
        Turn LED on.

        Returns:
            Current LED state dictionary
        """
        with self._lock:
            self._stop_blinking_internal()
            gpio.output(self.pin, PinState.HIGH.value)
            self._state.is_on = True
            self._state.last_changed = datetime.now(timezone.utc).isoformat()
            return self.get_state()

    def off(self) -> dict:
        """
        Turn LED off.

        Returns:
            Current LED state dictionary
        """
        with self._lock:
            self._stop_blinking_internal()
            gpio.output(self.pin, PinState.LOW.value)
            self._state.is_on = False
            self._state.last_changed = datetime.now(timezone.utc).isoformat()
            return self.get_state()

    def toggle(self) -> dict:
        """
        Toggle LED state.

        Returns:
            Current LED state dictionary
        """
        with self._lock:
            if self._state.is_on:
                return self.off()
            else:
                return self.on()

    def blink(self, interval: float = 0.5) -> dict:
        """
        Start blinking the LED.

        Args:
            interval: Blink interval in seconds (default: 0.5s)

        Returns:
            Current LED state dictionary
        """
        with self._lock:
            if self._state.blink_active:
                return self.get_state()

            self._state.blink_active = True
            self._state.blink_interval = interval
            self._stop_blink.clear()

            def blink_loop():
                while not self._stop_blink.is_set():
                    with self._lock:
                        if not self._state.blink_active:
                            break
                        current_on = self._state.is_on
                        # Toggle state directly without calling on()/off() (which would stop blink)
                        new_state = not current_on
                        self._state.is_on = new_state
                        self._state.last_changed = datetime.now(timezone.utc).isoformat()

                    # Set GPIO state
                    if new_state:
                        gpio.output(self.pin, PinState.HIGH.value)
                    else:
                        gpio.output(self.pin, PinState.LOW.value)

                    self._stop_blink.wait(interval)

            self._blink_thread = threading.Thread(target=blink_loop, daemon=True)
            self._blink_thread.start()

            return self.get_state()

    def stop_blink(self) -> dict:
        """
        Stop blinking and turn LED off.

        Returns:
            Current LED state dictionary
        """
        with self._lock:
            self._stop_blinking_internal()
            self.off()
            return self.get_state()

    def _stop_blinking_internal(self) -> None:
        """Internal method to stop blinking (assumes lock is held)."""
        if self._state.blink_active:
            self._state.blink_active = False
            self._stop_blink.set()
            # Don't join thread if it's the current thread (avoids RuntimeError)
            if self._blink_thread and self._blink_thread.is_alive() and self._blink_thread != threading.current_thread():
                self._blink_thread.join(timeout=1.0)
            self._blink_thread = None

    def get_state(self) -> dict:
        """
        Get current LED state.

        Returns:
            Dictionary with LED state information
        """
        with self._lock:
            # Get GPIO state directly from pin config (pin is OUTPUT)
            pin_config = gpio._pins.get(self.pin)
            gpio_state = pin_config.state.value if pin_config else 0
            return {
                "pin": self.pin,
                "color": self.color.value,
                "is_on": self._state.is_on,
                "blink_active": self._state.blink_active,
                "blink_interval": self._state.blink_interval,
                "last_changed": self._state.last_changed,
                "gpio_state": gpio_state
            }

    def cleanup(self) -> None:
        """Clean up LED resources."""
        with self._lock:
            self._stop_blinking_internal()
            self.off()


# Global singleton instances for PERIMETER hardware
green_led = LED(pin=17, color=LEDColor.GREEN)
red_led = LED(pin=27, color=LEDColor.RED)