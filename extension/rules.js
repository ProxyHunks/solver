// Slide-puzzle rules. Each rule says where the background, puzzle piece and drag handle are.
// IMPORTANT: GeeTest selectors below are from memory of their public widgets and have not been
// checked against the live sites. Edit this list (or add rules for your target sites) without
// touching any other code. `kind` is the backend task type.
window.__SOLVR_SLIDE_RULES = [
  {
    name: 'GeeTest v4', kind: 'geetest_slide',
    open: '.geetest_btn_click, .geetest_radar_tip',
    bg: '.geetest_bg', piece: '.geetest_slice_bg', handle: '.geetest_btn',
  },
  {
    name: 'GeeTest v3', kind: 'geetest_slide',
    open: '.geetest_radar_tip',
    bg: '.geetest_canvas_bg canvas, .geetest_canvas_bg', piece: '.geetest_canvas_slice canvas, .geetest_canvas_slice', handle: '.geetest_slider_button',
  },
  // Add more, for example:
  // { name: 'My site', kind: 'captchafox_slide', hosts: ['example.com'], bg: '#bg', piece: '#piece', handle: '#handle' },
];
