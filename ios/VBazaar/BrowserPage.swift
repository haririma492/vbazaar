import SwiftUI
import UIKit
import WebKit

enum BrowserPurpose: Equatable {
    case orders, owner, tour

    var symbol: String {
        switch self {
        case .orders: "bag"
        case .owner: "storefront"
        case .tour: "figure.walk"
        }
    }

    func failure(_ status: Int?) -> (String, String) {
        switch (self, status) {
        case (.orders, 404):
            ("Orders are offline", "The order service is being set up. Your pastry selections are saved on this iPhone.")
        case (.owner, 404):
            ("My Shop is offline", "The shop dashboard is being set up. Return here to sign in when it’s ready.")
        case (.orders, _):
            ("Couldn’t load orders", "Check your connection and try again. Your pastry selections are saved on this iPhone.")
        case (.owner, _):
            ("Couldn’t open My Shop", "Check your connection and try again.")
        case (.tour, _):
            ("Couldn’t open the tour", "Check your connection and try again.")
        }
    }
}

private enum BrowserPhase: Equatable {
    case loading, ready, failed(Int?)
}

struct SiteScreen: View {
    let title: String
    let path: String
    let purpose: BrowserPurpose
    let explore: () -> Void

    var body: some View {
        NavigationStack {
            BrowserPage(url: Site.url(path), purpose: purpose, explore: explore)
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbarBackground(BazaarPalette.paper, for: .navigationBar, .tabBar)
                .toolbarBackground(.visible, for: .navigationBar, .tabBar)
        }
    }
}

struct BrowserPage: View {
    let url: URL
    let purpose: BrowserPurpose
    var explore: (() -> Void)? = nil
    @State private var phase: BrowserPhase = .loading
    @State private var retry = UUID()

    var body: some View {
        WebPage(url: url, phase: $phase, purpose: purpose, explore: explore)
            .id(retry)
            .overlay {
                switch phase {
                case .loading:
                    ProgressView().tint(BazaarPalette.accent)
                        .frame(maxWidth: .infinity, maxHeight: .infinity).background(BazaarPalette.paper)
                case .failed(let status):
                    failurePanel(status)
                case .ready:
                    EmptyView()
                }
            }
            .background(BazaarPalette.paper)
            .onChange(of: url) { _, _ in phase = .loading }
    }

    private func failurePanel(_ status: Int?) -> some View {
        let (title, detail) = purpose.failure(status)
        return ScrollView {
            VStack(spacing: 15) {
                Image(systemName: purpose.symbol)
                    .font(.system(size: 25, weight: .medium))
                    .foregroundStyle(BazaarPalette.accent)
                    .frame(width: 60, height: 60)
                    .background(BazaarPalette.softGreen, in: .circle)
                    .accessibilityHidden(true)
                Text(title).font(.system(.title2, design: .serif, weight: .semibold))
                    .foregroundStyle(BazaarPalette.ink).accessibilityAddTraits(.isHeader)
                Text(detail).font(.subheadline).foregroundStyle(BazaarPalette.muted)
                Button("Try again") { phase = .loading; retry = UUID() }
                    .buttonStyle(.borderedProminent)
                if let explore { Button("Explore bakeries", action: explore) }
            }
            .multilineTextAlignment(.center)
            .padding(23)
            .frame(maxWidth: 395)
            .background(BazaarPalette.surface, in: .rect(cornerRadius: 20))
            .overlay { RoundedRectangle(cornerRadius: 20).strokeBorder(BazaarPalette.border) }
            .padding(.horizontal, 22)
            .padding(.vertical, 46)
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(BazaarPalette.paper)
    }
}

private struct WebPage: UIViewRepresentable {
    let url: URL
    @Binding var phase: BrowserPhase
    let purpose: BrowserPurpose
    let explore: (() -> Void)?

    func makeCoordinator() -> Coordinator { Coordinator(phase: $phase, purpose: purpose, explore: explore) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.websiteDataStore = .default()
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        view.isOpaque = false
        view.backgroundColor = .clear
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.explore = explore
        guard context.coordinator.requested != url else { return }
        context.coordinator.requested = url
        view.load(URLRequest(url: url))
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        @Binding private var phase: BrowserPhase
        var requested: URL?
        let purpose: BrowserPurpose
        var explore: (() -> Void)?

        init(phase: Binding<BrowserPhase>, purpose: BrowserPurpose, explore: (() -> Void)?) {
            _phase = phase
            self.purpose = purpose
            self.explore = explore
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
            // The web tours use the public bazaar URL as their return link.
            // Inside the iPhone app that means the native Explore root, not a web page.
            let isMainNavigation = navigationAction.targetFrame?.isMainFrame != false
            let homeHosts: [String] = [Site.origin.host ?? "", "vbazaar.app", "www.vbazaar.app"]
            if isMainNavigation, url.scheme == "https", homeHosts.contains(url.host ?? ""),
               url.path.isEmpty || url.path == "/" {
                if purpose == .tour, let explore {
                    decisionHandler(.cancel)
                    DispatchQueue.main.async { explore() }
                    return
                }
                // Account tabs must never display the public homepage, even after a redirect.
                decisionHandler(.cancel)
                phase = .failed(nil)
                return
            }
            if isMainNavigation, purpose != .tour, homeHosts.contains(url.host ?? ""),
               url.path != "/iphone" && url.path != "/iphone/" {
                decisionHandler(.cancel)
                phase = .failed(nil)
                return
            }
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
                phase = .failed(response.statusCode)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { phase = .loading }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { phase = .ready }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { phase = .failed(nil) }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { phase = .failed(nil) }
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { phase = .failed(nil) }
    }
}
