"""End-to-end integration tests for PERIMETER backend."""

import time
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.hardware.security_controller import security_controller, SecurityState
from app.hardware.pir_sensor import pir_sensor
from app.hardware.led import green_led, red_led
from app.hardware.buzzer import buzzer
from app.hardware.virtual_gpio import gpio
from app.core.concurrency import concurrency_manager, start_concurrency_integration, stop_concurrency_integration
from app.db.database import get_db_connection, init_db


class TestE2EIntegration:
    """Complete end-to-end integration test suite for PERIMETER."""

    @classmethod
    def setup_class(cls):
        """Initialize database and test client for class."""
        init_db()
        cls.client = TestClient(app)

    def setup_method(self):
        """Reset hardware, state and database before each test."""
        security_controller.cleanup()
        green_led.cleanup()
        red_led.cleanup()
        buzzer.cleanup()
        pir_sensor.cleanup()
        gpio.cleanup()
        time.sleep(0.1)

    def teardown_method(self):
        """Cleanup after each test."""
        security_controller.cleanup()
        green_led.cleanup()
        red_led.cleanup()
        buzzer.cleanup()
        pir_sensor.cleanup()
        gpio.cleanup()
        time.sleep(0.1)

    def test_e2e_full_intrusion_pipeline(self):
        """
        Test ARM -> Motion -> Intrusion -> Hardware Activation -> Database Storage -> Disarm flow.
        """
        # 1. System starts DISARMED
        state_resp = self.client.get("/api/v1/hardware/state")
        assert state_resp.status_code == 200
        assert state_resp.json()["state"] == "disarmed"
        assert state_resp.json()["armed"] is False

        # 2. Arm system immediately
        arm_resp = self.client.post("/api/v1/hardware/arm", json={"immediate": True})
        assert arm_resp.status_code == 200
        assert arm_resp.json()["state"] == "armed"
        assert arm_resp.json()["armed"] is True
        assert green_led.get_state()["is_on"] is True

        # 3. Simulate motion detection
        motion_resp = self.client.post("/api/v1/hardware/motion", json={})
        assert motion_resp.status_code == 200
        assert motion_resp.json()["motion_triggered"] is True

        # 4. Verify system transition to ALARM and hardware activation
        state = security_controller.get_state()
        assert state["state"] == "alarm"
        assert state["alarm_active"] is True
        assert red_led.get_state()["blink_active"] is True
        assert buzzer.get_state()["is_active"] is True

        # 5. Verify intrusion event persisted in database
        events_resp = self.client.get("/api/v1/hardware/events?limit=10")
        assert events_resp.status_code == 200
        events = events_resp.json()["events"]
        assert len(events) >= 1
        latest_event = events[0]
        assert latest_event["event_type"] == "intrusion"
        assert latest_event["pin"] == 4
        assert latest_event["state"] == 1

        # 6. Acknowledge alarm
        ack_resp = self.client.post("/api/v1/hardware/acknowledge")
        assert ack_resp.status_code == 200
        assert ack_resp.json()["state"] == "armed"
        assert ack_resp.json()["alarm_active"] is False
        assert red_led.get_state()["is_on"] is False
        assert buzzer.get_state()["is_active"] is False
        assert green_led.get_state()["is_on"] is True

        # 7. Disarm system
        disarm_resp = self.client.post("/api/v1/hardware/disarm")
        assert disarm_resp.status_code == 200
        assert disarm_resp.json()["state"] == "disarmed"
        assert disarm_resp.json()["armed"] is False
        assert green_led.get_state()["is_on"] is False

    def test_e2e_disarmed_motion_ignored(self):
        """Verify motion detected while DISARMED never triggers alarm or alerts."""
        # System is DISARMED
        security_controller.disarm(silent=True)
        assert security_controller.get_state()["state"] == "disarmed"

        # Motion occurs
        motion_resp = self.client.post("/api/v1/hardware/motion", json={})
        assert motion_resp.status_code == 200

        # System must remain DISARMED, alarm inactive, hardware quiet
        state = security_controller.get_state()
        assert state["state"] == "disarmed"
        assert state["alarm_active"] is False
        assert red_led.get_state()["is_on"] is False
        assert buzzer.get_state()["is_active"] is False

    def test_e2e_concurrency_ipc_and_process_endpoints(self):
        """Test process status, start/stop and IPC queue health API endpoints."""
        status_resp = self.client.get("/api/v1/process/status")
        assert status_resp.status_code == 200
        assert "status" in status_resp.json()
        assert "sensor_process" in status_resp.json()

        queue_resp = self.client.get("/api/v1/process/events/queue")
        assert queue_resp.status_code == 200
        assert "event_queue_size" in queue_resp.json()
        assert "alert_queue_size" in queue_resp.json()

        health_resp = self.client.get("/api/v1/process/health")
        assert health_resp.status_code == 200
        assert "healthy" in health_resp.json()

    def test_e2e_websocket_handshake(self):
        """Test WebSocket connection and ping/pong handling."""
        with self.client.websocket_connect("/api/v1/ws") as ws:
            handshake = ws.receive_json()
            assert handshake["type"] == "CONNECTION_ESTABLISHED"
            assert handshake["system"] == "PERIMETER"

            ws.send_json({"type": "PING"})
            pong = ws.receive_json()
            assert pong["type"] == "PONG"
            assert "timestamp" in pong
