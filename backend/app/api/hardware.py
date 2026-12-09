"""Hardware API endpoints for PERIMETER."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

from app.hardware.security_controller import security_controller, SecurityState
from app.hardware.pir_sensor import pir_sensor
from app.hardware.led import green_led, red_led
from app.hardware.buzzer import buzzer
from app.hardware.virtual_gpio import gpio

router = APIRouter(prefix="/hardware", tags=["Hardware"])


# Request/Response models
class ArmRequest(BaseModel):
    immediate: bool = False


class MotionRequest(BaseModel):
    duration: Optional[float] = None


class HardwareStateResponse(BaseModel):
    state: str
    armed: bool
    alarm_active: bool
    cooldown_remaining: float
    hardware: dict


@router.get("/state", response_model=HardwareStateResponse)
def get_hardware_state():
    """Get complete hardware and security system state."""
    return security_controller.get_state()


@router.post("/arm")
def arm_system(request: ArmRequest):
    """
    Arm the security system.

    - immediate=false: Starts exit delay (15s default) before arming
    - immediate=true: Arms immediately without delay
    """
    result = security_controller.arm(immediate=request.immediate)
    return result


@router.post("/disarm")
def disarm_system():
    """Disarm the security system."""
    result = security_controller.disarm()
    return result


@router.post("/acknowledge")
def acknowledge_alarm():
    """Acknowledge active alarm (silences it, returns to armed state)."""
    result = security_controller.acknowledge_alarm()
    return result


@router.post("/motion")
def trigger_motion(request: MotionRequest):
    """
    Trigger simulated motion detection on PIR sensor.

    - duration: Optional seconds to keep motion active (None = indefinite until /motion/stop)
    """
    event = pir_sensor.trigger_motion(duration=request.duration)
    return {
        "motion_triggered": True,
        "event": {
            "timestamp": event.timestamp,
            "pin": event.pin,
            "state": event.state,
            "duration": event.duration
        },
        "system_state": security_controller.get_state()
    }


@router.post("/motion/stop")
def stop_motion():
    """Stop simulated motion detection."""
    event = pir_sensor.trigger_no_motion()
    return {
        "motion_stopped": True,
        "event": {
            "timestamp": event.timestamp,
            "pin": event.pin,
            "state": event.state,
            "duration": event.duration
        },
        "system_state": security_controller.get_state()
    }


@router.post("/test/intrusion")
def test_intrusion():
    """Manually trigger a test intrusion (only works when armed)."""
    result = security_controller.trigger_intrusion_test()
    return result


@router.get("/gpio")
def get_gpio_state():
    """Get state of all GPIO pins."""
    return gpio.get_all_pins()


@router.get("/gpio/{pin}")
def get_pin_state(pin: int):
    """Get state of a specific GPIO pin."""
    try:
        return gpio.get_pin_state(pin)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/gpio/{pin}/output")
def set_pin_output(pin: int, state: int):
    """Set output state of a GPIO pin (0 or 1)."""
    try:
        gpio.output(pin, state)
        return gpio.get_pin_state(pin)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/leds")
def get_leds_state():
    """Get state of all LEDs."""
    return {
        "green": green_led.get_state(),
        "red": red_led.get_state()
    }


@router.post("/leds/green/on")
def green_led_on():
    return green_led.on()


@router.post("/leds/green/off")
def green_led_off():
    return green_led.off()


@router.post("/leds/green/blink")
def green_led_blink(interval: float = 0.5):
    return green_led.blink(interval)


@router.post("/leds/red/on")
def red_led_on():
    return red_led.on()


@router.post("/leds/red/off")
def red_led_off():
    return red_led.off()


@router.post("/leds/red/blink")
def red_led_blink(interval: float = 0.5):
    return red_led.blink(interval)


@router.get("/buzzer")
def get_buzzer_state():
    """Get buzzer state."""
    return buzzer.get_state()


@router.post("/buzzer/on")
def buzzer_on():
    return buzzer.on()


@router.post("/buzzer/off")
def buzzer_off():
    return buzzer.off()


@router.post("/buzzer/pattern/{pattern}")
def buzzer_pattern(pattern: str):
    """Play a buzzer pattern: continuous, pulse, alert, warning, chirp"""
    from app.hardware.buzzer import BuzzerPattern
    try:
        bp = BuzzerPattern(pattern)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid pattern. Valid: {[p.value for p in BuzzerPattern]}")
    return buzzer.play_pattern(bp)


@router.post("/buzzer/chirp")
def buzzer_chirp(duration: float = 0.1):
    return buzzer.chirp(duration)


@router.get("/pir")
def get_pir_state():
    """Get PIR sensor state."""
    return pir_sensor.get_state()


@router.get("/events")
def get_recent_events(limit: int = 50):
    """Get recent security events."""
    return {"events": security_controller.get_recent_events(limit)}