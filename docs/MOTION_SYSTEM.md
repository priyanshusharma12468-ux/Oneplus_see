# Motion

Reuse src/performance/animation.js through Motion for entry and Presence for exit. Use play for measured reordering. Page entry takes 270 ms, reveal 210 ms, sheet 300 ms, tab 170 ms and reorder 190 ms at nominal quality. The engine can shorten or bypass effects.

Keep movement small. Animate opacity and transforms instead of blur or geometry. ShortcutEditor measures positions before a move, reads new positions together after layout and animates the offset to zero. Avoid measuring every pointer move or camera frame.

Retain system reduced motion, user motion settings and performance profiles. Test rapid back navigation, cancellation and backgrounding. Content must remain usable when animation is skipped. Legacy motion outside these flows has not been migrated wholesale.
