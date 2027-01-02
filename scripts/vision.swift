import Foundation
import Vision
guard CommandLine.arguments.count == 3 else { exit(2) }
let input = URL(fileURLWithPath:CommandLine.arguments[1])
let output = URL(fileURLWithPath:CommandLine.arguments[2])
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true
if #available(macOS 13.0, *) { request.automaticallyDetectsLanguage = true }
try VNImageRequestHandler(url:input, options:[:]).perform([request])
let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
let data = try JSONSerialization.data(withJSONObject:["ok":true,"lines":lines,"lang":"Apple Vision"])
try data.write(to:output, options:.atomic)
