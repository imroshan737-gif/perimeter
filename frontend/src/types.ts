export interface HardwareState {
  state: string;
  armed: boolean;
  alarm_active: boolean;
  cooldown_remaining: number;
  hardware: {
    green_led: {
      is_on: boolean;
      blink_active: boolean;
      pin: number;
      gpio_state: number;
    };
    red_led: {
      is_on: boolean;
      blink_active: boolean;
      pin: number;
      gpio_state: number;
    };
    buzzer: {
      is_active: boolean;
      pattern: string | null;
      pin: number;
      gpio_state: number;
    };
    pir_sensor: {
      motion_detected: boolean;
      pin: number;
      gpio_state: number;
    };
  };
}

export interface IntruderRef {
  x: number;
  y: number;
  z: number;
  floor: number;
  room: string;
}