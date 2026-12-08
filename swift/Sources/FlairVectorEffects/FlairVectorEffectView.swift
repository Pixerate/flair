import SwiftUI

/**
 * Plays one of Flair's vector effects, fitted whole in the view over a clear background.
 *
 *     FlairVectorEffectView(FlairVectorEffect("item-unlock", preset: "Legendary"), loops: false) { done() }
 *
 * It plays from the start when it appears and when `effect` changes. With `loops` it rests on its
 * last frame for the effect's hold, then starts again; without, it stops on the last frame and
 * calls `onFinished` once. Paused, it shows its last frame, which is what to show for Reduce Motion.
 */
public struct FlairVectorEffectView: View {
    private let effect: FlairVectorEffect
    private let loops: Bool
    private let isPaused: Bool
    private let onFinished: (() -> Void)?

    @State private var playback: FlairVectorPlayback?
    @State private var start = Date()
    @State private var finished = false

    public init(_ effect: FlairVectorEffect, loops: Bool = true, isPaused: Bool = false, onFinished: (() -> Void)? = nil) {
        self.effect = effect
        self.loops = loops
        self.isPaused = isPaused
        self.onFinished = onFinished
    }

    public var body: some View {
        TimelineView(.animation(paused: isPaused || finished || playback == nil)) { timeline in
            Canvas(rendersAsynchronously: false) { context, size in
                guard let playback else { return }
                let time = position(playback, at: timeline.date)
                context.withCGContext { ctx in
                    try? playback.draw(at: time, in: ctx, rect: CGRect(origin: .zero, size: size))
                }
            }
        }
        .task(id: effect) {
            playback = try? FlairVectorEngine.shared.play(effect)
            start = Date()
            finished = false
            guard !loops, !isPaused, let playback else { return }
            try? await Task.sleep(nanoseconds: UInt64((playback.duration + playback.hold) * 1_000_000_000))
            guard !Task.isCancelled else { return }
            finished = true
            onFinished?()
        }
        .accessibilityHidden(true)
    }

    /// Seconds into the effect at `date`.
    private func position(_ playback: FlairVectorPlayback, at date: Date) -> TimeInterval {
        if isPaused || finished { return playback.duration }
        let elapsed = date.timeIntervalSince(start)
        guard loops else { return min(elapsed, playback.duration) }
        let cycle = playback.duration + playback.hold
        return cycle > 0 ? min(elapsed.truncatingRemainder(dividingBy: cycle), playback.duration) : 0
    }
}

#Preview("Item unlock") {
    FlairVectorEffectView(FlairVectorEffect("item-unlock"))
        .frame(width: 240, height: 240)
        .padding()
        .background(Color(white: 0.12))
}

#Preview("Loot chest, once") {
    FlairVectorEffectView(FlairVectorEffect("loot-chest", preset: "Legendary"), loops: false)
        .frame(width: 280, height: 260)
        .padding()
}
