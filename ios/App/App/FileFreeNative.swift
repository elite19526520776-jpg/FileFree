import AVFoundation
import Capacitor
import UIKit
import Vision
import VisionKit

final class FileFreeBridgeController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(FileFreeVisionPlugin())
        bridge?.registerPluginInstance(FileFreeFilesPlugin())
    }
}

// Only the app's staging cache is accepted across the web/native boundary.
private func stagedFile(_ call: CAPPluginCall, in folder: String) -> URL? {
    guard let uri = call.getString("uri"), let url = URL(string: uri), url.isFileURL,
          let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else { return nil }
    let root = cache.appendingPathComponent(folder).standardizedFileURL.resolvingSymlinksInPath()
    let file = url.standardizedFileURL.resolvingSymlinksInPath()
    guard file.path.hasPrefix(root.path + "/"),
          (try? file.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true else { return nil }
    return file
}

@objc(FileFreeVisionPlugin)
final class FileFreeVisionPlugin: CAPPlugin, CAPBridgedPlugin, VNDocumentCameraViewControllerDelegate {
    let identifier = "FileFreeVisionPlugin"
    let jsName = "FileFreeVision"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discard", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelRecognition", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "copyText", returnType: CAPPluginReturnPromise)
    ]

    private let scanQueue = DispatchQueue(label: "FileFree.scan", qos: .userInitiated)
    private let ocrQueue = DispatchQueue(label: "FileFree.ocr", qos: .userInitiated)
    private var scanCall: CAPPluginCall?
    private let requestLock = NSLock()
    private var requests: [UUID: VNRecognizeTextRequest] = [:]

    private static var scanRoot: URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("FileFreeScans", isDirectory: true)
    }

    override func load() {
        scanQueue.async {
            let manager = FileManager.default
            let folders = (try? manager.contentsOfDirectory(at: Self.scanRoot, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
            for item in folders where UUID(uuidString: item.lastPathComponent) != nil {
                let modified = try? item.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
                if let modified, Date().timeIntervalSince(modified) > 600 { try? manager.removeItem(at: item) }
            }
        }
    }

    @objc func scan(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard VNDocumentCameraViewController.isSupported, self.scanCall == nil else {
                call.reject("Document camera unavailable"); return
            }
            self.scanCall = call
            switch AVCaptureDevice.authorizationStatus(for: .video) {
            case .authorized: self.presentScanner(call)
            case .notDetermined:
                AVCaptureDevice.requestAccess(for: .video) { granted in
                    DispatchQueue.main.async {
                        if granted { self.presentScanner(call) }
                        else { self.rejectScan("Camera permission unavailable") }
                    }
                }
            default: self.rejectScan("Camera permission unavailable")
            }
        }
    }

    private func presentScanner(_ call: CAPPluginCall) {
        guard scanCall === call, let presenter = bridge?.viewController, presenter.viewIfLoaded?.window != nil,
              presenter.presentedViewController == nil else {
            rejectScan("Document camera unavailable"); return
        }
        let scanner = VNDocumentCameraViewController()
        scanner.delegate = self
        scanner.modalPresentationStyle = .fullScreen
        presenter.present(scanner, animated: true)
    }

    private func rejectScan(_ message: String) {
        scanCall?.reject(message)
        scanCall = nil
    }

    func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        controller.dismiss(animated: true) {
            self.scanCall?.resolve(["pages": []])
            self.scanCall = nil
        }
    }

    func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
        controller.dismiss(animated: true) { self.rejectScan("Document camera unavailable") }
    }

    func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        controller.dismiss(animated: true) {
            guard let call = self.scanCall else { return }
            guard (1...16).contains(scan.pageCount) else {
                self.rejectScan("Scan page limit exceeded"); return
            }
            self.scanQueue.async {
                let id = UUID()
                let folder = Self.scanRoot.appendingPathComponent(id.uuidString, isDirectory: true)
                do {
                    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                    var pages: [[String: Any]] = []
                    var size = 0
                    for index in 0..<scan.pageCount {
                        let page = try autoreleasepool { () throws -> [String: Any] in
                            let image = scan.imageOfPage(at: index)
                            let longest = max(image.size.width, image.size.height)
                            guard longest > 0 else { throw ScanError.limit }
                            let ratio = min(1, 2400 / longest)
                            let output = CGSize(width: max(1, (image.size.width * ratio).rounded()),
                                                height: max(1, (image.size.height * ratio).rounded()))
                            let format = UIGraphicsImageRendererFormat()
                            format.scale = 1
                            format.opaque = true
                            let rendered = UIGraphicsImageRenderer(size: output, format: format).image { _ in
                                image.draw(in: CGRect(origin: .zero, size: output))
                            }
                            guard let data = rendered.jpegData(compressionQuality: 0.93) else { throw ScanError.limit }
                            size += data.count
                            guard size <= 64 * 1024 * 1024 else { throw ScanError.limit }
                            let path = folder.appendingPathComponent("page-\(index + 1).jpg")
                            try data.write(to: path, options: [.atomic, .completeFileProtection])
                            return ["path": path.absoluteString, "bytes": data.count]
                        }
                        pages.append(page)
                    }
                    call.resolve(["id": id.uuidString, "pages": pages])
                } catch {
                    try? FileManager.default.removeItem(at: folder)
                    call.reject("Could not prepare scan")
                }
                DispatchQueue.main.async { self.scanCall = nil }
            }
        }
    }

    private enum ScanError: Error { case limit }

    @objc func discard(_ call: CAPPluginCall) {
        if let value = call.getString("id"), let id = UUID(uuidString: value) {
            scanQueue.async {
                try? FileManager.default.removeItem(at: Self.scanRoot.appendingPathComponent(id.uuidString))
                call.resolve()
            }
        } else { call.resolve() }
    }

    @objc func recognize(_ call: CAPPluginCall) {
        let allowed = Set(["en-US", "zh-Hans", "zh-Hant"])
        guard let value = call.getString("id"), let id = UUID(uuidString: value),
              let url = stagedFile(call, in: "filefree-ocr"),
              let bytes = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize, (1...12_000_000).contains(bytes),
              let languages = call.getArray("languages") as? [String], (1...3).contains(languages.count),
              Set(languages).isSubset(of: allowed) else {
            call.reject("Invalid text recognition input"); return
        }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = languages
        request.usesLanguageCorrection = true
        requestLock.lock()
        guard requests.isEmpty else {
            requestLock.unlock()
            call.reject("Text recognition busy"); return
        }
        requests[id] = request
        requestLock.unlock()
        ocrQueue.async {
            defer {
                self.requestLock.lock()
                self.requests.removeValue(forKey: id)
                self.requestLock.unlock()
            }
            do {
                let supported = try request.supportedRecognitionLanguages()
                guard Set(languages).isSubset(of: Set(supported)) else {
                    call.reject("Text recognition language unavailable"); return
                }
                try VNImageRequestHandler(url: url, options: [:]).perform([request])
                let lines: [[String: Any]] = (request.results ?? []).compactMap { observation in
                    guard let candidate = observation.topCandidates(1).first else { return nil }
                    let bounds = observation.boundingBox
                    return ["text": candidate.string, "confidence": Int((candidate.confidence * 100).rounded()),
                            "x": bounds.minX, "y": 1 - bounds.maxY,
                            "width": bounds.width, "height": bounds.height]
                }
                call.resolve(["lines": lines])
            } catch { call.reject("Text recognition stopped or unavailable") }
        }
    }

    @objc func cancelRecognition(_ call: CAPPluginCall) {
        if let value = call.getString("id"), let id = UUID(uuidString: value) {
            requestLock.lock()
            let request = requests[id]
            requestLock.unlock()
            request?.cancel()
        }
        call.resolve()
    }

    @objc func copyText(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), text.utf8.count <= 1_000_000 else {
            call.reject("Invalid text"); return
        }
        DispatchQueue.main.async {
            UIPasteboard.general.setItems([["public.utf8-plain-text": text]], options: [.localOnly: true])
            call.resolve()
        }
    }
}

@objc(FileFreeFilesPlugin)
final class FileFreeFilesPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    let identifier = "FileFreeFilesPlugin"
    let jsName = "FileFreeFiles"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise)]
    private var pending: CAPPluginCall?

    @objc func save(_ call: CAPPluginCall) {
        guard let url = stagedFile(call, in: "filefree-save") else { call.reject("Invalid export"); return }
        DispatchQueue.main.async {
            guard self.pending == nil, let presenter = self.bridge?.viewController,
                  presenter.viewIfLoaded?.window != nil, presenter.presentedViewController == nil else {
                call.reject("File picker unavailable"); return
            }
            let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
            picker.delegate = self
            picker.isModalInPresentation = true
            self.pending = call
            presenter.present(picker, animated: true)
        }
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish() }
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finish() }

    private func finish() {
        let call = pending
        pending = nil
        call?.resolve()
    }
}
