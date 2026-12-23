// Each browser test file starts as a new device would. Storage carries from one file to the next run in the same
// worker, so what a file left became the next one's start: a fresh device's welcome leaves the Note-taker set, without
// tabs, and the side by side tests after it found no Open beside (the full run of 14 December).
localStorage.clear()
