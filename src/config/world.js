const TRAIN_SPEED = 14;
const DURATION = 216;
const LOOP_LENGTH = TRAIN_SPEED * DURATION;
const LAND_LIGHT = { x0: -768, z0: -960, w: 4608, h: 1920 };
const PANE_Z = 1.52;
const WINDOW_RECT = { xMin: -1.105, xMax: 1.105, yMin: 0.899, yMax: 2.101, z: -PANE_Z };
const CAMERA_VIEWS = {
  window: {label: '正对主窗', eye: [-0.08, 1.29, -0.58], yaw: 0, pitch: -0.02, fov: 50},
  left: {label: '左侧座', eye: [-0.65, 1.275, -0.66], yaw: 21.5 * Math.PI/180, pitch: -1.1 * Math.PI/180, fov: 53},
  right: {label: '右侧座', eye: [0.65, 1.275, -0.66], yaw: -21.5 * Math.PI/180, pitch: -1.1 * Math.PI/180, fov: 53}
};
