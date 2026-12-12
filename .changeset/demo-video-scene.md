---
"@pixerate/flair": minor
---

Demo videos of an app: `demoVideoScene(plan)` compiles a short plan (a stage, a theme, screen recordings with their marks and framings, and a timeline of splash, title, footage and end shots) into a scene, with footage clips at their own speeds on the app window, camera keys and captions at marks, the theme's cut between shots, and checks for camera moves under a cut and a poster frame that is not still. `DEMO_THEMES` (`apple`, `material`, `web`) hold the design language to extend with a brand. Placed layers take `radius` and `shadow`, and agents write a demo video with the `write_demo_video` tool. Retimed video records at up to 2048 pixels along its longer side.
