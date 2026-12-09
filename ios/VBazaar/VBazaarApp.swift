import SwiftUI

@main
struct VBazaarApp: App {
    var body: some Scene {
        WindowGroup { BazaarHome() }
    }
}

enum Site {
    static let origin = URL(string: Bundle.main.object(forInfoDictionaryKey: "VBAZAARBaseURL") as? String ?? "") ?? URL(string: "https://vbazaar.app")!

    static func url(_ path: String) -> URL {
        URL(string: path, relativeTo: origin)?.absoluteURL ?? origin
    }

    static func get<Value: Decodable>(_ path: String, as type: Value.Type) async throws -> Value {
        let (data, response) = try await URLSession.shared.data(from: url(path))
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(type, from: data)
    }
}

struct Bakery: Codable, Identifiable, Hashable {
    let slug: String
    let en: String
    let fa: String
    let path: String
    let image: String?
    let address: String
    let hours: String

    var id: String { slug }
    var cover: String { slug == "nuttime" ? "NutTimeCover" : "OranousCover" }

    static let featured = [
        Bakery(slug: "nuttime", en: "Nut Time", fa: "نات تایم", path: "/nuttime", image: nil, address: "", hours: ""),
        Bakery(slug: "oranous-bakery", en: "Oranous Bakery", fa: "شیرینی اورانوس", path: "/oranous", image: nil, address: "", hours: "")
    ]
}

struct Pastry: Decodable {
    let id: String
    let en: String
    let fa: String
    let thumb: String
    let priceCents: Int?
    let unit: String

    var name: String { en.isEmpty ? fa : en }
}

struct ShelfKit: Decodable {
    struct Shelf: Decodable {
        struct Section: Decodable { let products: [Pastry] }
        let id: String
        let sections: [Section]
    }
    let shelves: [Shelf]
}

struct PastryResult: Identifiable {
    let bakery: Bakery
    let shelf: String
    let pastry: Pastry
    var id: String { "\(bakery.slug):\(pastry.id)" }
}

struct Tour: Identifiable {
    let bakery: Bakery
    let path: String
    let title: String
    var id: String { path }
}

struct BazaarHome: View {
    private enum Tab: Hashable { case explore, orders, owner }
    @State private var tab: Tab = .explore
    @State private var bakeries = Bakery.featured
    @State private var tour: Tour?
    @State private var orderShop = ""
    @State private var search = ""
    @State private var results: [PastryResult] = []
    @State private var loaded = false

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack {
                RastehView(bakeries: bakeries, search: $search, matches: matches, loaded: loaded, openShelf: showShelf)
                .refreshable { await loadShops() }
                .toolbar(.hidden, for: .navigationBar)
                .toolbarBackground(BazaarPalette.paper, for: .tabBar)
                .toolbarBackground(.visible, for: .tabBar)
                .navigationDestination(for: Bakery.self) { bakery in
                    BakeryView(bakery: bakery, tour: { mode, path in
                        tour = Tour(bakery: bakery, path: path, title: mode)
                    }, order: { openOrders(bakery) })
                }
            }.tabItem { Label("Explore", systemImage: "storefront") }.tag(Tab.explore)

            SiteScreen(title: "Orders", path: "/iphone?shop=\(orderShop)", purpose: .orders) { tab = .explore }
                .tabItem { Label("Orders", systemImage: "bag") }.tag(Tab.orders)
            SiteScreen(title: "My Shop", path: "/iphone?view=owner", purpose: .owner) { tab = .explore }
                .tabItem { Label("My Shop", systemImage: "storefront.circle") }.tag(Tab.owner)
        }
        .tint(BazaarPalette.accent)
        .task { await loadShops() }
        .fullScreenCover(item: $tour) { route in
            NavigationStack {
                BrowserPage(url: Site.url(route.path), purpose: .tour)
                    .navigationTitle("\(route.bakery.en) · \(route.title)")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Back") { tour = nil }
                        }
                        ToolbarItem(placement: .primaryAction) {
                            Button("Order") { tour = nil; openOrders(route.bakery) }
                        }
                    }
            }
        }
    }

    private var matches: [PastryResult] {
        let term = search.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !term.isEmpty else { return [] }
        return results.filter {
            [$0.pastry.en, $0.pastry.fa, $0.bakery.en, $0.bakery.fa].contains { $0.localizedCaseInsensitiveContains(term) }
        }
    }

    private func openOrders(_ bakery: Bakery) { orderShop = bakery.slug; tab = .orders }

    private func showShelf(_ result: PastryResult) {
        var path = URLComponents()
        path.path = result.bakery.path
        path.queryItems = [URLQueryItem(name: "shelf", value: result.shelf), URLQueryItem(name: "product", value: result.pastry.id)]
        tour = Tour(bakery: result.bakery, path: path.string ?? result.bakery.path, title: "Free Tour")
    }

    private func loadShops() async {
        struct Response: Decodable { let shops: [Bakery] }
        if let response = try? await Site.get("/api/iphone/shops", as: Response.self), !response.shops.isEmpty {
            bakeries = response.shops
        }
        var collected: [PastryResult] = []
        for bakery in bakeries {
            struct Response: Decodable { let kit: ShelfKit }
            guard let response = try? await Site.get("/api/kit/\(bakery.slug)", as: Response.self) else { continue }
            var seen = Set<String>()
            for shelf in response.kit.shelves {
                for pastry in shelf.sections.flatMap(\.products) where !pastry.name.isEmpty && seen.insert(pastry.id).inserted {
                    collected.append(PastryResult(bakery: bakery, shelf: shelf.id, pastry: pastry))
                }
            }
        }
        results = collected
        loaded = true
    }

}
