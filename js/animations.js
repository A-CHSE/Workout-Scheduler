/* =========================================================================
   FitScheduler — exercise animations

   One renderer per movement pattern. Each returns a complete <svg> string.
   Animations are driven by CSS in styles/animations.css, scoped via the
   `id="anim-<pattern>"` attribute on the outer <svg>.

   Canvas: 190×260, same as the React version. Colors come from CSS vars.
   ========================================================================= */

window.FS = window.FS || {};

(function () {
  var COL_BODY   = 'var(--text)';
  var COL_DIM    = 'var(--text-dim)';
  var COL_ACCENT = 'var(--accent)';

  function head(cx, cy, r) {
    cx = cx == null ? 95 : cx;
    cy = cy == null ? 40 : cy;
    r  = r  == null ? 12 : r;
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + COL_BODY + '" stroke-width="3"/>';
  }

  function line(x1, y1, x2, y2, color) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
           '" stroke="' + (color || COL_BODY) + '" stroke-width="3" stroke-linecap="round"/>';
  }

  function ground(y) {
    y = y == null ? 240 : y;
    return '<line x1="10" y1="' + y + '" x2="180" y2="' + y +
           '" stroke="' + COL_DIM + '" stroke-width="1.5" stroke-dasharray="4 4"/>';
  }

  // Each renderer returns the inner SVG content (without the outer <svg>).
  var RENDERERS = {

    /* BENCH PRESS / PUSHUP */
    'press-horizontal': function () {
      return ground(220) +
        '<rect x="55" y="200" width="100" height="10" rx="3" fill="' + COL_DIM + '" opacity="0.5"/>' +
        '<line x1="60" y1="210" x2="60" y2="235" stroke="' + COL_DIM + '" stroke-width="3"/>' +
        '<line x1="150" y1="210" x2="150" y2="235" stroke="' + COL_DIM + '" stroke-width="3"/>' +
        head(60, 195, 10) +
        line(72, 200, 160, 200) +
        line(160, 200, 170, 230) +
        line(155, 200, 148, 230) +
        '<g class="limb-primary">' +
          line(95, 200, 95, 160) +
          line(95, 160, 95, 130) +
        '</g>' +
        '<g class="weight">' +
          '<line x1="65" y1="130" x2="125" y2="130" stroke="' + COL_ACCENT + '" stroke-width="4" stroke-linecap="round"/>' +
          '<rect x="58" y="122" width="7" height="16" fill="' + COL_ACCENT + '" rx="1"/>' +
          '<rect x="125" y="122" width="7" height="16" fill="' + COL_ACCENT + '" rx="1"/>' +
        '</g>';
    },

    /* OHP / DIPS */
    'press-vertical': function () {
      return ground() + head() +
        line(95, 52, 95, 130) +
        line(95, 130, 80, 200) + line(95, 130, 110, 200) +
        line(80, 200, 70, 238) + line(110, 200, 120, 238) +
        '<g class="limb-primary">' +
          line(95, 75, 75, 55) + line(95, 75, 115, 55) +
          line(75, 55, 70, 30) + line(115, 55, 120, 30) +
        '</g>' +
        '<g class="weight">' +
          '<line x1="55" y1="25" x2="135" y2="25" stroke="' + COL_ACCENT + '" stroke-width="4" stroke-linecap="round"/>' +
          '<rect x="48" y="17" width="7" height="16" fill="' + COL_ACCENT + '" rx="1"/>' +
          '<rect x="135" y="17" width="7" height="16" fill="' + COL_ACCENT + '" rx="1"/>' +
        '</g>';
    },

    /* PULLUP / LAT PULLDOWN */
    'pull-vertical': function () {
      return '<line x1="35" y1="20" x2="155" y2="20" stroke="' + COL_DIM + '" stroke-width="4"/>' +
        '<line x1="35" y1="15" x2="35" y2="25" stroke="' + COL_DIM + '" stroke-width="3"/>' +
        '<line x1="155" y1="15" x2="155" y2="25" stroke="' + COL_DIM + '" stroke-width="3"/>' +
        '<g class="torso">' +
          head(95, 85, 12) +
          line(95, 97, 95, 170) +
          line(95, 170, 80, 220) + line(95, 170, 110, 220) +
        '</g>' +
        '<g class="limb-primary">' +
          line(78, 20, 88, 75) + line(112, 20, 102, 75) +
        '</g>' +
        '<g class="weight">' +
          '<circle cx="78" cy="22" r="5" fill="' + COL_ACCENT + '"/>' +
          '<circle cx="112" cy="22" r="5" fill="' + COL_ACCENT + '"/>' +
        '</g>';
    },

    /* BARBELL ROW / FACE PULL */
    'pull-horizontal': function () {
      return ground() + head(75, 60, 12) +
        line(82, 68, 135, 90) +
        line(135, 90, 130, 160) + line(135, 90, 145, 160) +
        line(130, 160, 125, 238) + line(145, 160, 150, 238) +
        '<g class="limb-primary">' +
          line(95, 85, 130, 130) + line(100, 85, 135, 130) +
        '</g>' +
        '<g class="weight">' +
          '<line x1="115" y1="132" x2="150" y2="132" stroke="' + COL_ACCENT + '" stroke-width="4" stroke-linecap="round"/>' +
          '<rect x="108" y="124" width="7" height="16" fill="' + COL_ACCENT + '" rx="1"/>' +
          '<rect x="150" y="124" width="7" height="16" fill="' + COL_ACCENT + '" rx="1"/>' +
        '</g>';
    },

    /* DEADLIFT / RDL / HIP THRUST */
    'hinge': function () {
      return ground() +
        '<g class="torso">' +
          head(95, 50, 12) + line(95, 62, 95, 130) +
        '</g>' +
        line(95, 130, 80, 200) + line(95, 130, 110, 200) +
        line(80, 200, 70, 238) + line(110, 200, 120, 238) +
        '<g class="limb-primary">' + line(95, 85, 95, 180) + '</g>' +
        '<g class="weight">' +
          '<line x1="60" y1="210" x2="130" y2="210" stroke="' + COL_ACCENT + '" stroke-width="4" stroke-linecap="round"/>' +
          '<rect x="52" y="198" width="10" height="24" fill="' + COL_ACCENT + '" rx="2"/>' +
          '<rect x="128" y="198" width="10" height="24" fill="' + COL_ACCENT + '" rx="2"/>' +
        '</g>';
    },

    /* SQUAT / LEG PRESS / LUNGES */
    'squat': function () {
      return ground() +
        '<g class="squat-group">' +
          head() + line(95, 52, 95, 130) +
          line(95, 70, 75, 90) + line(95, 70, 115, 90) +
          '<line x1="70" y1="65" x2="120" y2="65" stroke="' + COL_ACCENT + '" stroke-width="4" stroke-linecap="round"/>' +
          '<rect x="62" y="57" width="8" height="16" fill="' + COL_ACCENT + '" rx="1"/>' +
          '<rect x="120" y="57" width="8" height="16" fill="' + COL_ACCENT + '" rx="1"/>' +
          line(95, 130, 80, 180) + line(95, 130, 110, 180) +
          line(80, 180, 75, 238) + line(110, 180, 115, 238) +
        '</g>';
    },

    /* CURL */
    'curl': function () {
      return ground() + head() +
        line(95, 52, 95, 130) +
        line(95, 130, 80, 200) + line(95, 130, 110, 200) +
        line(80, 200, 70, 238) + line(110, 200, 120, 238) +
        line(95, 75, 95, 110) +
        '<g class="forearm">' + line(95, 110, 95, 155) + '</g>' +
        '<g class="weight"><circle cx="95" cy="155" r="10" fill="' + COL_ACCENT + '"/></g>';
    },

    /* TRICEP EXTENSION / PUSHDOWN */
    'extension': function () {
      return ground() + head() +
        line(95, 52, 95, 130) +
        line(95, 130, 80, 200) + line(95, 130, 110, 200) +
        line(80, 200, 70, 238) + line(110, 200, 120, 238) +
        line(95, 75, 95, 110) +
        '<g class="forearm">' + line(95, 110, 95, 150) + '</g>' +
        '<g class="weight">' +
          '<line x1="95" y1="150" x2="95" y2="175" stroke="' + COL_DIM + '" stroke-width="2" stroke-dasharray="3 3"/>' +
          '<rect x="85" y="175" width="20" height="14" fill="' + COL_ACCENT + '" rx="2"/>' +
        '</g>';
    },

    /* CABLE FLY */
    'fly': function () {
      return ground() + head() +
        line(95, 52, 95, 130) +
        line(95, 130, 80, 200) + line(95, 130, 110, 200) +
        line(80, 200, 70, 238) + line(110, 200, 120, 238) +
        '<g class="arm-left">' +
          line(95, 85, 40, 95) +
          '<circle cx="40" cy="95" r="6" fill="' + COL_ACCENT + '"/>' +
        '</g>' +
        '<g class="arm-right">' +
          line(95, 85, 150, 95) +
          '<circle cx="150" cy="95" r="6" fill="' + COL_ACCENT + '"/>' +
        '</g>';
    },

    /* LATERAL RAISE */
    'raise-lateral': function () {
      return ground() + head() +
        line(95, 52, 95, 130) +
        line(95, 130, 80, 200) + line(95, 130, 110, 200) +
        line(80, 200, 70, 238) + line(110, 200, 120, 238) +
        '<g class="arm-left">' +
          line(95, 80, 95, 140) +
          '<circle cx="95" cy="140" r="7" fill="' + COL_ACCENT + '"/>' +
        '</g>' +
        '<g class="arm-right">' +
          line(95, 80, 95, 140) +
          '<circle cx="95" cy="140" r="7" fill="' + COL_ACCENT + '"/>' +
        '</g>';
    },

    /* CALF RAISE */
    'raise-calf': function () {
      return ground() +
        '<g class="body">' +
          head() + line(95, 52, 95, 130) +
          line(95, 130, 80, 200) + line(95, 130, 110, 200) +
          line(80, 200, 75, 225) + line(110, 200, 115, 225) +
          '<line x1="75" y1="225" x2="85" y2="225" stroke="' + COL_ACCENT + '" stroke-width="3" stroke-linecap="round"/>' +
          '<line x1="105" y1="225" x2="115" y2="225" stroke="' + COL_ACCENT + '" stroke-width="3" stroke-linecap="round"/>' +
        '</g>';
    },

    /* LEG CURL */
    'curl-leg': function () {
      return ground(220) +
        '<rect x="35" y="205" width="120" height="8" rx="2" fill="' + COL_DIM + '" opacity="0.5"/>' +
        head(60, 200, 9) +
        line(70, 205, 135, 205) +
        line(135, 205, 160, 205) +
        '<g class="lower-leg">' +
          line(160, 205, 160, 235) +
          '<circle cx="160" cy="235" r="7" fill="' + COL_ACCENT + '"/>' +
        '</g>';
    },

    /* PLANK */
    'plank': function () {
      return ground(180) +
        '<g class="body">' +
          head(45, 135, 10) +
          line(55, 135, 160, 140) +
          line(55, 135, 55, 175) + line(60, 175, 35, 175) +
          line(160, 140, 175, 175) +
        '</g>' +
        '<text x="95" y="210" text-anchor="middle" font-family="var(--font-mono)" font-size="11" fill="' + COL_ACCENT + '" letter-spacing="0.15em">HOLD</text>';
    },

    /* CRUNCH */
    'crunch': function () {
      return ground(210) +
        line(95, 170, 120, 150) + line(120, 150, 145, 200) +
        line(95, 170, 65, 200) +
        '<g class="torso">' +
          head(95, 150, 12) +
          line(95, 160, 95, 200) +
          line(95, 160, 82, 150) + line(95, 160, 108, 150) +
        '</g>';
    },

    /* HANGING LEG RAISE */
    'leg-raise': function () {
      return '<line x1="35" y1="20" x2="155" y2="20" stroke="' + COL_DIM + '" stroke-width="4"/>' +
        line(85, 20, 85, 60) + line(105, 20, 105, 60) +
        '<circle cx="85" cy="20" r="5" fill="' + COL_ACCENT + '"/>' +
        '<circle cx="105" cy="20" r="5" fill="' + COL_ACCENT + '"/>' +
        head(95, 75, 12) + line(95, 87, 95, 140) +
        '<g class="legs">' +
          line(95, 140, 85, 210) + line(95, 140, 105, 210) +
        '</g>';
    },

    /* DEFAULT */
    'default': function () {
      return ground() + head() +
        line(95, 52, 95, 130) +
        line(95, 75, 75, 110) + line(95, 75, 115, 110) +
        line(95, 130, 80, 200) + line(95, 130, 110, 200) +
        line(80, 200, 70, 238) + line(110, 200, 120, 238);
    },
  };

  /**
   * Render an exercise animation as a complete <svg> tag string.
   * Use directly inside template literals: ${FS.renderAnimation('squat', 60)}
   */
  FS.renderAnimation = function (pattern, size) {
    size = size || 160;
    var height = (size * 260) / 190;
    var renderer = RENDERERS[pattern] || RENDERERS['default'];
    return '<svg id="anim-' + pattern +
      '" viewBox="0 0 190 260" width="' + size +
      '" height="' + height +
      '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block">' +
      renderer() +
      '</svg>';
  };
})();
