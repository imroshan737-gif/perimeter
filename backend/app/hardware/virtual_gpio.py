"""Virtual GPIO module simulating Raspberry Pi pin states and I/O operations."""

import threading
from enum import Enum
from typing import Dict, Optional, Callable
from dataclasses import dataclass, field


class PinMode(Enum):
    """GPIO pin modes."""
    INPUT = "in"
    OUTPUT = "out"


class PinState(Enum):
    """GPIO pin states."""
    LOW = 0
    HIGH = 1


class PullUpDown(Enum):
    """GPIO pull-up/down resistor configurations."""
    OFF = "off"
    UP = "up"
    DOWN = "down"


@dataclass
class PinConfig:
    """Configuration for a single GPIO pin."""
    mode: PinMode = PinMode.INPUT
    state: PinState = PinState.LOW
    pull_up_down: PullUpDown = PullUpDown.OFF
    callback: Optional[Callable[[int], None]] = None


class VirtualGPIO:
    """
    Virtual GPIO simulation engine for Raspberry Pi.

    Simulates pin states, modes, and input/output operations without
    requiring physical hardware or RPi.GPIO library.
    """

    # BCM pin numbers that we simulate
    VALID_PINS = {4, 17, 18, 22, 23, 24, 25, 27}

    # Reserved pins for PERIMETER hardware
    PIR_PIN = 4       # PIR motion sensor input
    GREEN_LED_PIN = 17  # Green LED output
    RED_LED_PIN = 27    # Red LED output
    BUZZER_PIN = 22     # Buzzer output

    def __init__(self):
        self._pins: Dict[int, PinConfig] = {}
        self._lock = threading.RLock()
        self._initialized = False
        self._setup_default_pins()

    def _setup_default_pins(self) -> None:
        """Initialize default pin configurations for PERIMETER hardware."""
        for pin in self.VALID_PINS:
            self._pins[pin] = PinConfig()

        # Configure hardware-specific pins
        self._pins[self.PIR_PIN].mode = PinMode.INPUT
        self._pins[self.PIR_PIN].pull_up_down = PullUpDown.DOWN

        self._pins[self.GREEN_LED_PIN].mode = PinMode.OUTPUT
        self._pins[self.GREEN_LED_PIN].state = PinState.LOW

        self._pins[self.RED_LED_PIN].mode = PinMode.OUTPUT
        self._pins[self.RED_LED_PIN].state = PinState.LOW

        self._pins[self.BUZZER_PIN].mode = PinMode.OUTPUT
        self._pins[self.BUZZER_PIN].state = PinState.LOW

        self._initialized = True

    def setmode(self, mode: str) -> None:
        """
        Set GPIO numbering mode (BCM or BOARD).

        Args:
            mode: "BCM" or "BOARD" (only BCM is supported in simulation)
        """
        if mode.upper() not in ("BCM", "BOARD"):
            raise ValueError(f"Invalid mode: {mode}. Use 'BCM' or 'BOARD'")
        # In simulation, we only support BCM mode
        pass

    def setup(self, pin: int, mode: str, pull_up_down: str = "off") -> None:
        """
        Configure a GPIO pin.

        Args:
            pin: BCM pin number
            mode: "in" or "out"
            pull_up_down: "off", "up", or "down" (for input pins)
        """
        self._validate_pin(pin)

        with self._lock:
            pin_config = self._pins[pin]
            pin_config.mode = PinMode(mode.lower())

            if pin_config.mode == PinMode.INPUT:
                pin_config.pull_up_down = PullUpDown(pull_up_down.lower())
                # Set default state based on pull-up/down
                if pin_config.pull_up_down == PullUpDown.UP:
                    pin_config.state = PinState.HIGH
                else:
                    pin_config.state = PinState.LOW
            else:
                pin_config.state = PinState.LOW

    def output(self, pin: int, state: int) -> None:
        """
        Set output pin state.

        Args:
            pin: BCM pin number
            state: 0 (LOW) or 1 (HIGH)
        """
        self._validate_pin(pin)

        with self._lock:
            pin_config = self._pins[pin]
            if pin_config.mode != PinMode.OUTPUT:
                raise RuntimeError(f"Pin {pin} is not configured as OUTPUT")
            pin_config.state = PinState(state)
            # If it's an output pin that needs to trigger a simulated input event
            # (only if necessary for simulation flow), keep it as is.
            # But the primary simulation input trigger should be simulate_input()
            if pin_config.callback:
                self.trigger_event(pin)

    def input(self, pin: int) -> int:
        """
        Read input pin state.

        Args:
            pin: BCM pin number

        Returns:
            0 (LOW) or 1 (HIGH)
        """
        self._validate_pin(pin)

        with self._lock:
            pin_config = self._pins[pin]
            if pin_config.mode != PinMode.INPUT:
                raise RuntimeError(f"Pin {pin} is not configured as INPUT")
            return pin_config.state.value

    def read(self, pin: int) -> int:
        """
        Read pin state regardless of mode (for testing/inspection).

        Args:
            pin: BCM pin number

        Returns:
            0 (LOW) or 1 (HIGH)
        """
        self._validate_pin(pin)

        with self._lock:
            pin_config = self._pins[pin]
            return pin_config.state.value

    def simulate_input(self, pin: int, state: int) -> None:
        """
        Simulate an external input change (bypasses mode check).

        Args:
            pin: BCM pin number
            state: 0 (LOW) or 1 (HIGH)
        """
        self._validate_pin(pin)
        with self._lock:
            pin_config = self._pins[pin]
            pin_config.state = PinState(state)
            # Trigger callback if registered
            if pin_config.callback:
                # Call callback directly since we're already in the lock
                try:
                    pin_config.callback(pin)
                except Exception:
                    pass

    def add_event_detect(self, pin: int, callback: Callable[[int], None]) -> None:
        """
        Add event detection callback for pin state changes.

        Args:
            pin: BCM pin number
            callback: Function to call when pin state changes (receives pin number)
        """
        self._validate_pin(pin)

        with self._lock:
            pin_config = self._pins[pin]
            if pin_config.mode != PinMode.INPUT:
                raise RuntimeError(f"Pin {pin} is not configured as INPUT")
            pin_config.callback = callback

    def remove_event_detect(self, pin: int) -> None:
        """Remove event detection callback for a pin."""
        self._validate_pin(pin)

        with self._lock:
            self._pins[pin].callback = None

    def trigger_event(self, pin: int) -> None:
        """
        Manually trigger an event on a pin (for simulation/testing).

        Args:
            pin: BCM pin number
        """
        self._validate_pin(pin)

        with self._lock:
            pin_config = self._pins[pin]
            if pin_config.callback:
                pin_config.callback(pin)

    def get_pin_state(self, pin: int) -> Dict[str, any]:
        """
        Get complete pin state information.

        Args:
            pin: BCM pin number

        Returns:
            Dictionary with pin configuration and state
        """
        self._validate_pin(pin)

        with self._lock:
            pin_config = self._pins[pin]
            return {
                "pin": pin,
                "mode": pin_config.mode.value,
                "state": pin_config.state.value,
                "pull_up_down": pin_config.pull_up_down.value,
                "has_callback": pin_config.callback is not None
            }

    def get_all_pins(self) -> Dict[int, Dict[str, any]]:
        """Get state of all pins."""
        with self._lock:
            return {pin: self.get_pin_state(pin) for pin in self.VALID_PINS}

    def cleanup(self) -> None:
        """Reset all pins to default state."""
        with self._lock:
            self._setup_default_pins()

    def _validate_pin(self, pin: int) -> None:
        """Validate pin number."""
        if pin not in self.VALID_PINS:
            raise ValueError(f"Invalid pin {pin}. Valid pins: {sorted(self.VALID_PINS)}")


# Global singleton instance
gpio = VirtualGPIO()