// Xcode previews for FlairEffectView and FlairPipelineView. Kept apart from FlairEffectView.swift,
// which `flair export metal` writes from a template, because they use catalog effects (Aurora,
// Sparkles) that an exported package may not include.
#if canImport(SwiftUI) && canImport(MetalKit)
import SwiftUI

#Preview("Effect") {
    FlairEffectView(Aurora())
        .frame(minWidth: 320, minHeight: 200)
}

#Preview("Paused, fixed time", traits: .fixedLayout(width: 320, height: 200)) {
    FlairEffectView(Aurora(), isPaused: true, fixedTime: 2.5)
}

#Preview("Play and pause") {
    @Previewable @State var isPaused = false
    @Previewable @State var framesPerSecond = 60
    VStack(spacing: 12) {
        FlairEffectView(Aurora(), isPaused: isPaused, preferredFramesPerSecond: framesPerSecond)
            .frame(minWidth: 320, minHeight: 200)
        HStack {
            Toggle("Paused", isOn: $isPaused)
            Picker("Frame rate", selection: $framesPerSecond) {
                Text("30 fps").tag(30)
                Text("60 fps").tag(60)
                Text("120 fps").tag(120)
            }
        }
        .padding(.horizontal)
    }
    .padding(.bottom)
}

#Preview("Background and overlay") {
    Text("Flair")
        .font(.system(size: 64, weight: .black))
        .foregroundStyle(.white)
        .frame(minWidth: 320, minHeight: 200)
        .flairBackground(Aurora())
        .flairOverlay(Sparkles())
}

#Preview("Pipeline") {
    FlairPipelineView(passes: [
        FlairPipelinePass(Aurora()),
        FlairPipelinePass(Sparkles(), blend: .over),
    ])
    .frame(minWidth: 320, minHeight: 200)
}
#endif
