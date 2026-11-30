/*
 * Shared behaviour for the architecture pages in /designs: zoom and fit, drag
 * to pan, the "Highlight" chips, and the theme switch.
 *
 * Plain script, no build step: these pages are copied from web/public as they
 * are. The page's no-flash snippet has already set `data-theme` on <html>
 * before this runs; this file only changes it when the visitor asks.
 */
;(function () {
  var svg = document.getElementById('hld')
  var box = document.getElementById('board')
  var read = document.getElementById('z-read')

  /* Zoom. The board is drawn at its viewBox size, and "Fit" scales it to the
     width of the frame, never above 100%. */
  if (svg && box && read) {
    var view = svg.viewBox.baseVal
    var BASE_W = view.width
    var BASE_H = view.height
    var MIN = 0.2
    var MAX = 2
    var zoom = 1
    var fitMode = true

    var apply = function () {
      svg.style.width = Math.round(BASE_W * zoom) + 'px'
      svg.style.height = Math.round(BASE_H * zoom) + 'px'
      read.textContent = Math.round(zoom * 100) + '%'
    }
    var fit = function () {
      var w = box.clientWidth - 22
      zoom = Math.max(MIN, Math.min(1, w / BASE_W))
      fitMode = true
      apply()
    }
    var setZoom = function (z) {
      zoom = Math.max(MIN, Math.min(MAX, z))
      fitMode = false
      apply()
    }

    document.getElementById('z-in').addEventListener('click', function () { setZoom(zoom * 1.25) })
    document.getElementById('z-out').addEventListener('click', function () { setZoom(zoom / 1.25) })
    document.getElementById('z-full').addEventListener('click', function () { setZoom(1) })
    document.getElementById('z-fit').addEventListener('click', fit)
    window.addEventListener('resize', function () { if (fitMode) fit() })
    fit()

    /* Drag to pan, mouse only: touch already scrolls the frame natively. */
    var drag = null
    box.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      drag = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }
      box.classList.add('dragging')
    })
    window.addEventListener('pointermove', function (e) {
      if (!drag) return
      box.scrollLeft = drag.l - (e.clientX - drag.x)
      box.scrollTop = drag.t - (e.clientY - drag.y)
    })
    var end = function () {
      drag = null
      box.classList.remove('dragging')
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  /* Highlight chips. Each group in the SVG lists the paths it belongs to in
     `data-paths`; everything outside the chosen path is dimmed. */
  if (svg) {
    var groups = Array.prototype.slice.call(svg.querySelectorAll('[data-paths]'))
    var chips = Array.prototype.slice.call(document.querySelectorAll('.chip[data-focus]'))
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var focus = chip.getAttribute('data-focus')
        groups.forEach(function (g) {
          var paths = g.getAttribute('data-paths').split(/\s+/)
          g.classList.toggle('dim', focus !== 'all' && paths.indexOf(focus) === -1)
        })
        chips.forEach(function (other) {
          other.setAttribute('aria-pressed', other === chip ? 'true' : 'false')
        })
      })
    })
  }

  /* Theme. Same attribute and storage key as the app, so the choice made here
     is the one the portfolio opens with, and the other way round. */
  var toggle = document.getElementById('theme-toggle')
  if (toggle) {
    var root = document.documentElement
    var label = function () {
      var next = root.dataset.theme === 'light' ? 'dark' : 'light'
      toggle.setAttribute('aria-label', 'Switch to ' + next + ' theme')
    }
    label()
    toggle.addEventListener('click', function () {
      var next = root.dataset.theme === 'light' ? 'dark' : 'light'
      root.dataset.theme = next
      try {
        localStorage.setItem('theme', next)
      } catch (e) {
        // Storage blocked: the switch still works, it just is not remembered.
      }
      label()
    })
  }
})()
