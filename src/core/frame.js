// init(gl, ctx) receives the render targets, HDR flag and shared grain/white/black
// textures. All modules update in order, including while another module is isolated.
// draw(passId, frame) uses the currently bound target and restores its own GL state.
// Frame times t/dt are seconds, now is the RAF timestamp in ms, travel/eye are
// metres. vfov is in radians; lens contains the horizontal/vertical half-angle tangents.
const MODULES = [];
function registerModule(mod) { MODULES.push(mod); }

const WORLD_API = {
  heightAt: () => -6,
  treeMask: () => 0,
  boreCover: () => 0,
  bores: [[-430,79],[1519,1581],[2898,3440]],
  collectTrees: () => []
};
