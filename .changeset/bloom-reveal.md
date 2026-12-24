---
"@pixerate/flair": minor
---

Add `bloom-reveal`, a one-shot reveal for a generated picture: the squares of the Pixerate mark fly outward from the centre, growing and opening onto the picture until it fills the frame. A one-shot shader can now give its own `duration` (ms), which `playMoment`, `flairMoment` and `mountEffect({ loop: false })` play it for unless told otherwise; `bloom-reveal` takes 950.
