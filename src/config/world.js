const TRAIN_SPEED = 14;
const DURATION = 216;
const LOOP_LENGTH = TRAIN_SPEED * DURATION;
const LAND_LIGHT = { x0: -768, z0: -960, w: 4608, h: 1920 };
const PANE_Z = 1.52;
const WINDOW_RECT = { xMin: -1.105, xMax: 1.105, yMin: 0.899, yMax: 2.101, z: -PANE_Z };
const CAMERA_VIEWS = {
  // At 16:9 the glass spans ±1.21 m by y = 0.78–2.14 m in the viewer.
  // The wallpaper sits 10 cm farther back to keep the tickets above the taskbar.
  window: {label: '正对主窗', eye: [0, 1.405, 0.01], yaw: 0, pitch: 0, fov: 48, shift: [0, -0.08],
    wallpaper: {eye: [0, 1.385, 0.11], yaw: 0, pitch: 0, fov: 46.5, shift: [0, -0.052]}},
  left: {label: '左侧座', eye: [-0.65, 1.275, -0.66], yaw: 21.5 * Math.PI/180, pitch: -1.1 * Math.PI/180, fov: 53, shift: [0, 0]},
  right: {label: '右侧座', eye: [0.65, 1.275, -0.66], yaw: -21.5 * Math.PI/180, pitch: -1.1 * Math.PI/180, fov: 53, shift: [0, 0]}
};
