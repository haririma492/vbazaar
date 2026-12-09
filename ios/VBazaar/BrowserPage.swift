import SwiftUI
import WebKit

struct SiteScreen: View {
    let title: String
    let path: String

    var body: some View {
        NavigationStack {
            BrowserPage(url: Site.url(path)).navigationTitle(title).navigationBarTitleDisplayMode(.inline)
        }
    }
}

struct BrowserPage: View {
    let url: URL
    @State private var failed = false
    @State private var retry = UUID()

    var body: some View {
        WebPage(url: url, failed: $failed)
            .id(retry)
            .overlay {
                if failed {
                    ContentUnavailableView {
                        Label("This page is unavailable", systemImage: "wifi.exclamationmark")
                    } description: {
                        Text("Check your connection and try again.")
                    } actions: {
                        Button("Try Again") { failed = false; retry = UUID() }.buttonStyle(.borderedProminent)
                    }.background(.background)
                }
            }
            .onChange(of: url) { _, _ in failed = false }
    }
}

private struct WebPage: UIViewRepresentable {
    let url: URL
    @Binding var failed: Bool

    func makeCoordinator() -> Coordinator { Coordinator(failed: $failed) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.websiteDataStore = .default()
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        guard context.coordinator.requested != url else { return }
        context.coordinator.requested = url
        view.load(URLRequest(url: url))
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        @Binding private var failed: Bool
        var requested: URL?

        init(failed: Binding<Bool>) { _failed = failed }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
            if url.host == Site.origin.host && url.scheme == Site.origin.scheme {
                if navigationAction.targetFrame == nil {
                    webView.load(navigationAction.request)
                    decisionHandler(.cancel)
                } else { decisionHandler(.allow) }
            } else {
                if navigationAction.navigationType == .linkActivated,
                   ["https", "tel", "mailto", "sms"].contains(url.scheme ?? "") {
                    UIApplication.shared.open(url)
                }
                decisionHandler(.cancel)
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                     decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            if navigationResponse.isForMainFrame,
               let response = navigationResponse.response as? HTTPURLResponse, response.statusCode >= 400 {
                failed = true
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { failed = true }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { failed = true }
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { failed = true }
    }
}
