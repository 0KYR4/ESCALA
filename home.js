(function (global) {
  "use strict";

  const btnHomeReplay = document.getElementById("btnHomeReplay");

  if (btnHomeReplay) {
    btnHomeReplay.addEventListener("click", function () {
      if (global.EscalaSplash) global.EscalaSplash.play(true);
    });
  }

  if (global.EscalaSplash) global.EscalaSplash.play(false);
})(window);
