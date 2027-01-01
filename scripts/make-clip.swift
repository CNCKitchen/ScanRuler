// SPDX-License-Identifier: AGPL-3.0-only
// Makes the clip of an ⓘ card (src/ui/InfoClip.tsx) from a screen recording:
// scaled to the card, every second frame, H.264 at a bit rate that keeps a
// viewport's thin lines, no sound, and the index at the front of the file so
// it plays while it loads. Fifteen seconds of the viewport come to about
// 350 kB, a hundredth of the recording.
//
//   swift -suppress-warnings scripts/make-clip.swift <recording.mov> <clip.mp4> [width] [kbit/s] [every]
//
// width   of the clip in pixels, default 704: twice the 350 px a card gives
//         it, for a sharp picture on a dense screen. The height follows from
//         the recording's proportions.
// kbit/s  default 210. More for a clip whose whole picture moves all the time.
// every   keep one frame in this many, default 2: 15 a second from a
//         recording of 30.
//
// Prints the width and height to give the clip where it is used. Needs macOS:
// it encodes with the system's own AVFoundation and nothing else.
//
// Record the viewport alone (Shift-Cmd-5, a selected portion), a few seconds
// of one thing done once; it loops.

import AVFoundation
import CoreVideo

let args = CommandLine.arguments
guard args.count >= 3 else {
  print("usage: swift scripts/make-clip.swift <recording.mov> <clip.mp4> [width] [kbit/s] [every]")
  exit(2)
}
let source = URL(fileURLWithPath: args[1])
let target = URL(fileURLWithPath: args[2])
let width = args.count > 3 ? Int(args[3])! : 704
let bitRate = (args.count > 4 ? Int(args[4])! : 210) * 1000
let every = args.count > 5 ? Int(args[5])! : 2

let asset = AVURLAsset(url: source)
guard let track = try await asset.loadTracks(withMediaType: .video).first else {
  print("no video in \(source.path)")
  exit(1)
}
let duration = try await asset.load(.duration)
let natural = try await track.load(.naturalSize)
let frameRate = try await track.load(.nominalFrameRate)
// Even, as H.264 wants it.
let height = Int((Double(width) * natural.height / natural.width / 2).rounded()) * 2

try? FileManager.default.removeItem(at: target)

let reader = try AVAssetReader(asset: asset)
let frames = AVAssetReaderTrackOutput(track: track, outputSettings: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
  kCVPixelBufferWidthKey as String: width,
  kCVPixelBufferHeightKey as String: height,
])
reader.add(frames)

let writer = try AVAssetWriter(outputURL: target, fileType: .mp4)
// The index before the picture: a browser plays the clip from its first bytes.
writer.shouldOptimizeForNetworkUse = true
let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264,
  AVVideoWidthKey: width,
  AVVideoHeightKey: height,
  AVVideoColorPropertiesKey: [
    AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
    AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
    AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
  ],
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: bitRate,
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoH264EntropyModeKey: AVVideoH264EntropyModeCABAC,
    AVVideoMaxKeyFrameIntervalDurationKey: 10,
    AVVideoExpectedSourceFrameRateKey: Double(frameRate) / Double(every),
    AVVideoAllowFrameReorderingKey: true,
  ],
])
video.expectsMediaDataInRealTime = false
writer.add(video)

guard reader.startReading(), writer.startWriting() else {
  print("could not start: \(String(describing: reader.error ?? writer.error))")
  exit(1)
}
writer.startSession(atSourceTime: .zero)
var read = 0
var kept = 0
while let frame = frames.copyNextSampleBuffer() {
  defer { read += 1 }
  if read % every != 0 { continue }
  while !video.isReadyForMoreMediaData { usleep(2000) }
  guard video.append(frame) else { break }
  kept += 1
}
video.markAsFinished()
writer.endSession(atSourceTime: duration)
await writer.finishWriting()

guard writer.status == .completed else {
  print("failed: \(String(describing: writer.error))")
  exit(1)
}
// Moving the index to the front is done through a second file beside the
// clip, which the system does not always take away again.
let folder = target.deletingLastPathComponent()
for name in (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? [] where name.hasPrefix(target.lastPathComponent + ".sb-") {
  try? FileManager.default.removeItem(at: folder.appendingPathComponent(name))
}
let bytes = (try FileManager.default.attributesOfItem(atPath: target.path)[.size] as? NSNumber)?.intValue ?? 0
print("\(target.lastPathComponent): width: \(width), height: \(height) · \(kept) frames, \(String(format: "%.1f", duration.seconds)) s, \(bytes / 1000) kB")
