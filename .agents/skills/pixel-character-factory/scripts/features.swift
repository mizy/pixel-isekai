import Foundation
import Vision

let samples = try CommandLine.arguments.dropFirst().map { file -> VNFeaturePrintObservation in
    let request = VNGenerateImageFeaturePrintRequest()
    let handler = VNImageRequestHandler(url: URL(fileURLWithPath: file), options: [:])
    try handler.perform([request])
    guard let result = request.results?.first as? VNFeaturePrintObservation else {
        throw NSError(domain: "missing features", code: 1)
    }
    return result
}
let matrix = try samples.map { a in
    try samples.map { b -> Float in
        var d: Float = 0
        try a.computeDistance(&d, to: b)
        return d
    }
}
print(String(decoding: try JSONEncoder().encode(matrix), as: UTF8.self))
