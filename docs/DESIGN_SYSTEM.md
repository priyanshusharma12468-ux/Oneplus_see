# Luminous interface

Use src/styles/foundation.css after the theme definitions. It adds spacing, type, touch and timing tokens without redefining the palette. Use existing semantic foreground, secondary text, glass, line and accent variables. Keep the original home mountain, feature tones and animated mark. Avoid page-wide overrides of native inputs and buttons.

Use Action for labelled or icon actions, FieldSearch for local discovery, Choice for selection, Toggle for binary settings, Range for bounded values, Panel for grouped controls and Feedback for progress, recovery and empty states. Controls live in src/components/Controls.jsx. Retain the existing modal, bottom sheet, skeleton and toast components. Use a 44px touch target and allow text to wrap. Label icon-only actions and keep focus visible.

Run the development server and open /dev/design to compare theme states. App.jsx excludes the preview route from production. Compare small screens at 320, 360, 390 and 430 CSS pixels. Check enlarged text and keyboard access separately.

Feature metadata lives in src/personal/features.js. Keep shared/personal.js shortcut IDs stable for stored preferences. Search is local and tolerates a single typo in longer terms. Registry availability describes navigation, not provider uptime. Ask for hardware access only during use.
