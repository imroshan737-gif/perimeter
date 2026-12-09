# PERIMETER Building Architecture Specification

**Coordinate System:** Origin (0,0,0) at Floor 1 center of the main hall.
**Units:** Meters.
**Scale:** 1 unit = 1 meter.

---

## 1. Building Overview
- **Type:** Commercial Office & Data Center.
- **Floors:** 3 (Ground, Floor 2, Roof/Technical).
- **Interconnections:** Central stairwell, elevator shaft.

## 2. Floor Layout & Room Definitions

| Floor | ID | Room Name | Dimensions (WxHxD) | Position (x,y,z) | Restricted |
|---|---|---|---|---|---|
| 1 | F1-LOB | Lobby/Entrance | 6x4x6 | (0,0,0) | No |
| 1 | F1-HL1 | Main Hall | 12x4x8 | (0,0,0) | No |
| 1 | F1-OFF1 | Office 1 | 4x4x4 | (-8,0,2) | No |
| 1 | F1-OFF2 | Office 2 | 4x4x4 | (-8,0,-2) | No |
| 1 | F1-SRV | Server Room | 6x4x4 | (8,0,0) | Yes |
| 2 | F2-LAB | Tech Lab | 12x4x8 | (0,4,0) | No |
| 2 | F2-STOR | Secure Storage | 4x4x4 | (8,4,2) | Yes |
| 2 | F2-ARC | Archive | 4x4x4 | (-8,4,2) | Yes |
| 2 | F2-SEC | Security Room | 4x4x4 | (-8,4,-2) | Yes |
| 3 | F3-TECH | Technical Plant | 12x2x8 | (0,8,0) | Yes |

## 3. Sensor Topology (PIR Sensors)

| Sensor ID | Floor | Room ID | Position (x,y,z) | Coverage Radius |
|---|---|---|---|---|
| PIR-001 | 1 | F1-LOB | (0, 0, 0) | 3m |
| PIR-002 | 1 | F1-OFF1 | (-8, 0, 2) | 2m |
| PIR-003 | 1 | F1-SRV | (8, 0, 0) | 2m |
| PIR-004 | 2 | F2-SEC | (-8, 4, -2) | 2m |
| PIR-005 | 2 | F2-STOR | (8, 4, 2) | 2m |

## 4. Wall & Transition Logic
- **Walls:** Thickness 0.2m. Perimeter walls enclose the specific room dimensions.
- **Doors:** 1m wide, centered on room entry walls.
- **Stairwell:** Occupies 2x2m space at coordinate (6, y, 4) on F1 and F2.
- **Corridors:** 2m wide, connecting Main Hall to rooms.
