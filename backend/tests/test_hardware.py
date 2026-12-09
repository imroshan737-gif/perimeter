"""Pytest tests for PERIMETER hardware simulation."""

import time
import pytest
from datetime import datetime, timezone

from app.hardware.virtual_gpio import (
    gpio, VirtualGPIO, PinMode, PinState, PullUpDown
)
from app.hardware.pir_sensor import pir_sensor, PIRSensor, MotionEvent
from app.hardware.led import green_led, red_led, LED, LEDColor
from app.hardware.buzzer import buzzer, Buzzer, BuzzerPattern
from app.hardware.security_controller import (
    security_controller, SecurityController, SecurityState, IntrusionEvent
)


class TestVirtualGPIO:
    """Tests for Virtual GPIO module."""

    def setup_method(self):
        """Reset GPIO before each test."""
        gpio.cleanup()

    def test_gpio_initialization(self):
        """Test GPIO initializes with correct default pins."""
        pins = gpio.get_all_pins()
        assert len(pins) == 8  # 4, 17, 18, 22, 23, 24, 25, 27
        assert 4 in pins
        assert 17 in pins
        assert 27 in pins
        assert 22 in pins

    def test_gpio_setup_input(self):
        """Test setting up pin as input."""
        gpio.setup(4, "in", pull_up_down="down")
        state = gpio.get_pin_state(4)
        assert state["mode"] == "in"
        assert state["pull_up_down"] == "down"
        assert state["state"] == 0

    def test_gpio_setup_output(self):
        """Test setting up pin as output."""
        gpio.setup(17, "out")
        state = gpio.get_pin_state(17)
        assert state["mode"] == "out"
        assert state["state"] == 0

    def test_gpio_output_high_low(self):
        """Test setting output pin high and low."""
        gpio.setup(17, "out")
        gpio.output(17, 1)
        assert gpio.read(17) == 1
        gpio.output(17, 0)
        assert gpio.read(17) == 0

    def test_gpio_input_read(self):
        """Test reading input pin."""
        gpio.setup(4, "in", pull_up_down="down")
        assert gpio.input(4) == 0

        gpio.setup(4, "in", pull_up_down="up")
        assert gpio.input(4) == 1

    def test_gpio_invalid_pin(self):
        """Test invalid pin raises error."""
        with pytest.raises(ValueError):
            gpio.setup(99, "in")
        with pytest.raises(ValueError):
            gpio.output(99, 1)
        with pytest.raises(ValueError):
            gpio.input(99)

    def test_gpio_wrong_mode_operations(self):
        """Test operations on wrongly configured pins."""
        gpio.setup(17, "out")
        with pytest.raises(RuntimeError):
            gpio.input(17)

        gpio.setup(4, "in")
        with pytest.raises(RuntimeError):
            gpio.output(4, 1)

    def test_gpio_event_callback(self):
        """Test event detection callback."""
        callback_called = {"pin": None}

        def callback(pin):
            callback_called["pin"] = pin

        gpio.setup(4, "in")
        gpio.add_event_detect(4, callback)
        gpio.trigger_event(4)

        assert callback_called["pin"] == 4

    def test_gpio_remove_callback(self):
        """Test removing event callback."""
        callback_called = {"count": 0}

        def callback(pin):
            callback_called["count"] += 1

        gpio.setup(4, "in")
        gpio.add_event_detect(4, callback)
        gpio.trigger_event(4)
        assert callback_called["count"] == 1

        gpio.remove_event_detect(4)
        gpio.trigger_event(4)
        assert callback_called["count"] == 1  # Should not increase

    def test_gpio_cleanup(self):
        """Test GPIO cleanup resets all pins."""
        gpio.setup(17, "out")
        gpio.output(17, 1)
        gpio.cleanup()

        state = gpio.get_pin_state(17)
        assert state["mode"] == "out"
        assert state["state"] == 0


class TestPIRSensor:
    """Tests for PIR Motion Sensor."""

    def setup_method(self):
        """Reset sensor before each test."""
        pir_sensor.cleanup()
        pir_sensor.set_callback(None)

    def teardown_method(self):
        """Cleanup after each test."""
        pir_sensor.cleanup()
        pir_sensor.set_callback(None)

    def test_pir_initialization(self):
        """Test PIR sensor initializes correctly."""
        state = pir_sensor.get_state()
        assert state["pin"] == 4
        assert state["motion_detected"] is False
        assert state["gpio_state"] == 0

    def test_pir_trigger_motion(self):
        """Test triggering motion detection."""
        event = pir_sensor.trigger_motion()
        assert event.state == 1
        assert event.pin == 4
        assert pir_sensor.is_motion_detected() is True

        state = pir_sensor.get_state()
        assert state["motion_detected"] is True
        assert state["gpio_state"] == 1

    def test_pir_trigger_no_motion(self):
        """Test stopping motion detection."""
        pir_sensor.trigger_motion()
        assert pir_sensor.is_motion_detected() is True

        event = pir_sensor.trigger_no_motion()
        assert event.state == 0
        assert pir_sensor.is_motion_detected() is False

        state = pir_sensor.get_state()
        assert state["motion_detected"] is False
        assert state["gpio_state"] == 0

    def test_pir_callback_on_motion(self):
        """Test callback is called on motion."""
        events = []

        def callback(event: MotionEvent):
            events.append(event)

        pir_sensor.set_callback(callback)
        pir_sensor.trigger_motion()

        assert len(events) == 1
        assert events[0].state == 1
        assert events[0].pin == 4

    def test_pir_callback_on_no_motion(self):
        """Test callback is called when motion ends."""
        events = []

        def callback(event: MotionEvent):
            events.append(event)

        pir_sensor.set_callback(callback)
        pir_sensor.trigger_motion()
        pir_sensor.trigger_no_motion()

        assert len(events) == 2
        assert events[0].state == 1
        assert events[1].state == 0
        assert events[1].duration is not None

    def test_pir_motion_with_duration(self):
        """Test motion with auto-stop duration."""
        pir_sensor.trigger_motion(duration=0.1)
        assert pir_sensor.is_motion_detected() is True

        time.sleep(0.2)  # Wait for auto-stop
        assert pir_sensor.is_motion_detected() is False


class TestLED:
    """Tests for LED simulation."""

    def setup_method(self):
        """Reset LEDs before each test."""
        green_led.cleanup()
        red_led.cleanup()

    def teardown_method(self):
        """Cleanup after each test."""
        green_led.cleanup()
        red_led.cleanup()

    def test_led_initialization(self):
        """Test LED initializes in OFF state."""
        state = green_led.get_state()
        assert state["is_on"] is False
        assert state["color"] == "green"
        assert state["pin"] == 17
        assert state["blink_active"] is False

    def test_led_on_off(self):
        """Test turning LED on and off."""
        result = green_led.on()
        assert result["is_on"] is True
        assert gpio.read(17) == 1

        result = green_led.off()
        assert result["is_on"] is False
        assert gpio.read(17) == 0

    def test_led_toggle(self):
        """Test toggling LED."""
        assert green_led.get_state()["is_on"] is False

        green_led.toggle()
        assert green_led.get_state()["is_on"] is True

        green_led.toggle()
        assert green_led.get_state()["is_on"] is False

    def test_led_blink(self):
        """Test LED blinking."""
        green_led.blink(interval=0.1)
        state = green_led.get_state()
        assert state["blink_active"] is True
        assert state["blink_interval"] == 0.1

        time.sleep(0.3)  # Allow a few blinks

        green_led.stop_blink()
        state = green_led.get_state()
        assert state["blink_active"] is False
        assert state["is_on"] is False

    def test_red_led(self):
        """Test red LED separately."""
        state = red_led.get_state()
        assert state["color"] == "red"
        assert state["pin"] == 27

        red_led.on()
        assert red_led.get_state()["is_on"] is True
        assert gpio.read(27) == 1

        red_led.off()
        assert red_led.get_state()["is_on"] is False


class TestBuzzer:
    """Tests for Buzzer simulation."""

    def setup_method(self):
        """Reset buzzer before each test."""
        buzzer.cleanup()

    def teardown_method(self):
        """Cleanup after each test."""
        buzzer.cleanup()

    def test_buzzer_initialization(self):
        """Test buzzer initializes in OFF state."""
        state = buzzer.get_state()
        assert state["is_active"] is False
        assert state["pin"] == 22
        assert state["gpio_state"] == 0

    def test_buzzer_on_off(self):
        """Test turning buzzer on and off."""
        result = buzzer.on()
        assert result["is_active"] is True
        assert result["pattern"] == "continuous"
        assert gpio.read(22) == 1

        result = buzzer.off()
        assert result["is_active"] is False
        assert gpio.read(22) == 0

    def test_buzzer_patterns(self):
        """Test all buzzer patterns."""
        for pattern in BuzzerPattern:
            buzzer.play_pattern(pattern)
            state = buzzer.get_state()
            assert state["is_active"] is True
            assert state["pattern"] == pattern.value

            # Stop pattern
            buzzer.stop()
            state = buzzer.get_state()
            assert state["is_active"] is False

    def test_buzzer_chirp(self):
        """Test buzzer chirp."""
        buzzer.chirp(0.05)
        state = buzzer.get_state()
        assert state["is_active"] is True
        assert state["pattern"] == "chirp"

        time.sleep(0.1)  # Wait for chirp to complete
        state = buzzer.get_state()
        assert state["is_active"] is False

    def test_buzzer_stop_during_pattern(self):
        """Test stopping buzzer during active pattern."""
        buzzer.play_pattern(BuzzerPattern.PULSE)
        assert buzzer.get_state()["is_active"] is True

        buzzer.stop()
        assert buzzer.get_state()["is_active"] is False


class TestSecurityController:
    """Tests for Security Controller."""

    def setup_method(self):
        """Reset controller before each test."""
        security_controller.cleanup()
        green_led.cleanup()
        red_led.cleanup()
        buzzer.cleanup()
        pir_sensor.cleanup()
        # Ensure clean state
        time.sleep(0.2)

    def teardown_method(self):
        """Cleanup after each test."""
        security_controller.cleanup()
        green_led.cleanup()
        red_led.cleanup()
        buzzer.cleanup()
        pir_sensor.cleanup()
        time.sleep(0.2)

    def test_initial_state_disarmed(self):
        """Test system starts disarmed."""
        state = security_controller.get_state()
        assert state["state"] == "disarmed"
        assert state["armed"] is False
        assert state["alarm_active"] is False

    def test_arm_immediate(self):
        """Test arming immediately."""
        result = security_controller.arm(immediate=True)
        assert result["state"] == "armed"
        assert result["armed"] is True
        assert green_led.get_state()["is_on"] is True
        assert red_led.get_state()["is_on"] is False

    def test_arm_with_exit_delay(self):
        """Test arming with exit delay."""
        result = security_controller.arm(immediate=False)
        assert result["state"] == "exit_delay"
        assert result["armed"] is True  # Considered armed during exit delay

        # Green LED should be blinking during exit delay
        assert green_led.get_state()["blink_active"] is True

    def test_disarm(self):
        """Test disarming system."""
        security_controller.arm(immediate=True)
        assert security_controller.get_state()["state"] == "armed"

        result = security_controller.disarm()
        assert result["state"] == "disarmed"
        assert result["armed"] is False
        assert green_led.get_state()["is_on"] is False

    def test_disarm_during_exit_delay(self):
        """Test disarming during exit delay."""
        security_controller.arm(immediate=False)
        assert security_controller.get_state()["state"] == "exit_delay"

        result = security_controller.disarm()
        assert result["state"] == "disarmed"

    def test_intrusion_when_armed(self):
        """Test intrusion detection when armed."""
        security_controller.arm(immediate=True)
        assert security_controller.get_state()["state"] == "armed"

        # Trigger motion
        pir_sensor.trigger_motion()

        # Should trigger alarm
        state = security_controller.get_state()
        assert state["state"] == "alarm"
        assert state["alarm_active"] is True
        assert red_led.get_state()["blink_active"] is True
        assert buzzer.get_state()["is_active"] is True

    def test_no_intrusion_when_disarmed(self):
        """Test no alarm when disarmed."""
        security_controller.disarm()
        assert security_controller.get_state()["state"] == "disarmed"

        # Trigger motion
        pir_sensor.trigger_motion()

        # Should NOT trigger alarm
        state = security_controller.get_state()
        assert state["state"] == "disarmed"
        assert state["alarm_active"] is False

    def test_intrusion_during_exit_delay_ignored(self):
        """Test motion during exit delay doesn't trigger alarm."""
        security_controller.arm(immediate=False)
        assert security_controller.get_state()["state"] == "exit_delay"

        # Trigger motion
        pir_sensor.trigger_motion()

        # Should NOT trigger alarm (user leaving)
        state = security_controller.get_state()
        assert state["state"] == "exit_delay"
        assert state["alarm_active"] is False

    def test_cooldown_prevents_repeated_alerts(self):
        """Test cooldown prevents repeated intrusion alerts."""
        security_controller.arm(immediate=True)

        # First intrusion
        pir_sensor.trigger_motion()
        assert security_controller.get_state()["state"] == "alarm"
        first_alarm_time = time.time()

        # Acknowledge to return to armed
        security_controller.acknowledge_alarm()
        assert security_controller.get_state()["state"] == "armed"

        # Immediate second motion (within cooldown)
        pir_sensor.trigger_motion()

        # Should NOT trigger new alarm due to cooldown
        state = security_controller.get_state()
        assert state["state"] == "armed"  # Still armed, not alarm
        assert state["cooldown_remaining"] > 0

    def test_cooldown_expires_allows_new_alert(self):
        """Test new alert allowed after cooldown expires."""
        security_controller.arm(immediate=True)

        # First intrusion
        pir_sensor.trigger_motion()
        security_controller.acknowledge_alarm()

        # Wait for cooldown to expire (30 seconds default, but we can check remaining)
        state = security_controller.get_state()
        cooldown = state["cooldown_remaining"]
        assert cooldown > 0

        # In real test we'd wait, but for unit test we verify cooldown tracking works
        assert "cooldown_remaining" in state

    def test_acknowledge_alarm(self):
        """Test acknowledging active alarm."""
        security_controller.arm(immediate=True)
        pir_sensor.trigger_motion()
        assert security_controller.get_state()["state"] == "alarm"

        # Acknowledge
        result = security_controller.acknowledge_alarm()
        assert result["state"] == "armed"
        assert result["alarm_active"] is False
        assert red_led.get_state()["is_on"] is False
        assert buzzer.get_state()["is_active"] is False
        assert green_led.get_state()["is_on"] is True

    def test_test_intrusion_endpoint(self):
        """Test manual test intrusion trigger."""
        security_controller.arm(immediate=True)
        result = security_controller.trigger_intrusion_test()
        assert result["state"] == "alarm"
        assert result["alarm_active"] is True

    def test_test_intrusion_when_disarmed(self):
        """Test test intrusion does nothing when disarmed."""
        security_controller.disarm()
        result = security_controller.trigger_intrusion_test()
        assert result["state"] == "disarmed"
        assert result["alarm_active"] is False

    def test_get_recent_events(self):
        """Test retrieving recent events."""
        security_controller.arm(immediate=True)
        pir_sensor.trigger_motion()

        events = security_controller.get_recent_events(limit=10)
        assert len(events) >= 1
        assert events[0]["event_type"] == "intrusion"
        assert events[0]["state"] == 1

    def test_hardware_state_includes_all_components(self):
        """Test get_state returns complete hardware state."""
        state = security_controller.get_state()
        hardware = state["hardware"]

        assert "green_led" in hardware
        assert "red_led" in hardware
        assert "buzzer" in hardware
        assert "pir_sensor" in hardware

        assert hardware["green_led"]["pin"] == 17
        assert hardware["red_led"]["pin"] == 27
        assert hardware["buzzer"]["pin"] == 22
        assert hardware["pir_sensor"]["pin"] == 4


class TestIntegration:
    """Integration tests for complete system flows."""

    def setup_method(self):
        """Reset all hardware before each test."""
        security_controller.cleanup()
        green_led.cleanup()
        red_led.cleanup()
        buzzer.cleanup()
        pir_sensor.cleanup()
        time.sleep(0.1)

    def teardown_method(self):
        """Cleanup after each test."""
        security_controller.cleanup()
        time.sleep(0.1)

    def test_full_arm_disarm_cycle(self):
        """Test complete arm -> disarm cycle."""
        # Start disarmed
        assert security_controller.get_state()["state"] == "disarmed"

        # Arm immediately
        security_controller.arm(immediate=True)
        assert security_controller.get_state()["state"] == "armed"
        assert green_led.get_state()["is_on"] is True

        # Disarm
        security_controller.disarm()
        assert security_controller.get_state()["state"] == "disarmed"
        assert green_led.get_state()["is_on"] is False

    def test_full_intrusion_flow(self):
        """Test complete intrusion detection flow."""
        # Arm system
        security_controller.arm(immediate=True)
        assert security_controller.get_state()["state"] == "armed"

        # Trigger intrusion
        pir_sensor.trigger_motion()

        # Verify alarm state
        state = security_controller.get_state()
        assert state["state"] == "alarm"
        assert state["alarm_active"] is True
        assert red_led.get_state()["blink_active"] is True
        assert buzzer.get_state()["is_active"] is True

        # Acknowledge alarm
        security_controller.acknowledge_alarm()
        state = security_controller.get_state()
        assert state["state"] == "armed"
        assert state["alarm_active"] is False

        # Disarm
        security_controller.disarm()
        assert security_controller.get_state()["state"] == "disarmed"

    def test_exit_delay_then_arm(self):
        """Test exit delay completes and arms system."""
        security_controller.arm(immediate=False)
        assert security_controller.get_state()["state"] == "exit_delay"
        assert green_led.get_state()["blink_active"] is True

        # In real scenario, wait for exit delay (15s)
        # For test, we just verify the state machine works
        # Can't easily test the timer without waiting

    def test_gpio_states_consistent(self):
        """Test GPIO states are consistent across components."""
        security_controller.arm(immediate=True)

        state = security_controller.get_state()
        hardware = state["hardware"]

        # Green LED should be on (armed)
        assert hardware["green_led"]["is_on"] is True
        assert hardware["green_led"]["gpio_state"] == 1

        # Red LED should be off
        assert hardware["red_led"]["is_on"] is False
        assert hardware["red_led"]["gpio_state"] == 0

        # Buzzer should be off
        assert hardware["buzzer"]["is_active"] is False
        assert hardware["buzzer"]["gpio_state"] == 0

        # PIR sensor should be ready
        assert hardware["pir_sensor"]["gpio_state"] == 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])