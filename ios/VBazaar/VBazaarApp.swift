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
    var logo: String? = nil
    let address: String
    let hours: String

    var id: String { slug }
    var cover: String { slug == "nuttime" ? "NutTimeCover" : "OranousCover" }

    static let featured = [
        Bakery(slug: "nuttime", en: "Nuttime", fa: "نات تایم", path: "/nuttime", image: nil, address: "", hours: ""),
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

    var name: String { [en, fa].filter { !$0.isEmpty }.joined(separator: " · ") }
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

struct Tour: Identifiable, Hashable {
    let bakery: Bakery
    let path: String
    let title: String
    var id: String { path }
}

func searchKey(_ value: String) -> String {
    value.folding(options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive], locale: nil)
        .replacingOccurrences(of: "ي", with: "ی")
        .replacingOccurrences(of: "ك", with: "ک")
        .replacingOccurrences(of: "‌", with: " ")
        .components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ")
}

func searchMatches(_ query: String, _ fields: [String]) -> Bool {
    let text = searchKey(fields.joined(separator: " "))
    let words = searchKey(query).split(separator: " ")
    return !words.isEmpty && words.allSatisfy { text.contains($0) }
}

struct BazaarHome: View {
    private enum Tab: Hashable { case explore, orders, owner }
    @State private var tab: Tab = .explore
    @State private var bakeries = Bakery.featured
    @State private var explorePath = NavigationPath()
    @State private var orderShop = ""
    @State private var search = ""
    @State private var results: [PastryResult] = []
    @State private var loaded = false
    @State private var searchIncomplete = false

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack(path: $explorePath) {
                RastehView(bakeries: bakeries, search: $search, matches: matches, shopMatches: bakeries.filter { searchMatches(search, [$0.en, $0.fa]) }, loaded: loaded, searchIncomplete: searchIncomplete, openShelf: showShelf)
                .refreshable { await loadShops() }
                .toolbar(.hidden, for: .navigationBar)
                .toolbarBackground(BazaarPalette.paper, for: .tabBar)
                .toolbarBackground(.visible, for: .tabBar)
                .navigationDestination(for: Bakery.self) { bakery in
                    BakeryView(bakery: bakery, tour: { mode, path in
                        explorePath.append(Tour(bakery: bakery, path: path, title: mode))
                    }, order: { openOrders(bakery) })
                }
                .navigationDestination(for: Tour.self) { route in
                    BrowserPage(url: Site.url(route.path), purpose: .tour, explore: returnToExplore)
                        .navigationTitle("\(route.bakery.en) · \(route.title)")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar(.visible, for: .navigationBar)
                        .toolbar(.visible, for: .tabBar)
                        .toolbarBackground(BazaarPalette.paper, for: .tabBar)
                        .toolbarBackground(.visible, for: .tabBar)
                        .toolbar {
                            ToolbarItem(placement: .cancellationAction) {
                                Button("Home", systemImage: "house", action: returnToExplore)
                            }
                            ToolbarItem(placement: .primaryAction) {
                                Button("Order") { openOrders(route.bakery) }
                            }
                        }
                }
            }.tabItem { Label("Explore", systemImage: "storefront") }.tag(Tab.explore)

            SiteScreen(title: "Orders", path: "/iphone?shop=\(orderShop)", purpose: .orders) { returnToExplore() }
                .tabItem { Label("Orders", systemImage: "bag") }.tag(Tab.orders)
            SiteScreen(title: "My Shop", path: "/iphone?view=owner", purpose: .owner) { returnToExplore() }
                .id(tab == .owner)
                .tabItem { Label("My Shop", systemImage: "storefront.circle") }.tag(Tab.owner)
        }
        .tint(BazaarPalette.accent)
        .task { await loadShops() }
    }

    private var matches: [PastryResult] {
        let term = search.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !term.isEmpty else { return [] }
        return results.filter {
            searchMatches(term, [$0.pastry.en, $0.pastry.fa])
        }
    }

    private func returnToExplore() {
        explorePath = NavigationPath()
        search = ""
        tab = .explore
    }

    private func openOrders(_ bakery: Bakery) { orderShop = bakery.slug; tab = .orders }

    private func showShelf(_ result: PastryResult) {
        var path = URLComponents()
        path.path = result.bakery.path
        path.queryItems = [URLQueryItem(name: "shelf", value: result.shelf), URLQueryItem(name: "product", value: result.pastry.id)]
        explorePath.append(Tour(bakery: result.bakery, path: path.string ?? result.bakery.path, title: "Free Tour"))
    }

    private func loadShops() async {
        loaded = false
        struct Response: Decodable { let shops: [Bakery] }
        if let response = try? await Site.get("/api/iphone/shops", as: Response.self), !response.shops.isEmpty {
            bakeries = response.shops
        }
        var collected: [PastryResult] = []
        var failed = false
        for bakery in bakeries {
            struct Response: Decodable { let kit: ShelfKit }
            guard let response = try? await Site.get("/api/kit/\(bakery.slug)", as: Response.self) else {
                failed = true
                collected.append(contentsOf: results.filter { $0.bakery.slug == bakery.slug })
                continue
            }
            var seen = Set<String>()
            for shelf in response.kit.shelves {
                for pastry in shelf.sections.flatMap(\.products) where !pastry.name.isEmpty && seen.insert(pastry.id).inserted {
                    collected.append(PastryResult(bakery: bakery, shelf: shelf.id, pastry: pastry))
                }
            }
        }
        results = collected
        searchIncomplete = failed
        loaded = true
    }

}
