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
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        if search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            Text("بازار شیرینی ایرانی").font(.title2).foregroundStyle(.secondary)
                            ForEach(bakeries) { bakery in
                                NavigationLink(value: bakery) { BakeryCard(bakery: bakery) }
                                    .buttonStyle(.plain)
                            }
                        } else if matches.isEmpty {
                            ContentUnavailableView(loaded ? "No matching pastries" : "Looking up pastries", systemImage: "magnifyingglass")
                        } else {
                            ForEach(matches) { result in
                                Button { showShelf(result) } label: { pastryRow(result) }.buttonStyle(.plain)
                                Divider()
                            }
                        }
                    }
                    .frame(maxWidth: 620)
                    .padding()
                    .frame(maxWidth: .infinity)
                }
                .refreshable { await loadShops() }
                .searchable(text: $search, prompt: "Search pastries or bakeries")
                .navigationTitle("Iranian Pastry Rasteh")
                .navigationDestination(for: Bakery.self) { bakery in
                    BakeryView(bakery: bakery, tour: { mode, path in
                        tour = Tour(bakery: bakery, path: path, title: mode)
                    }, order: { openOrders(bakery) })
                }
            }.tabItem { Label("Explore", systemImage: "storefront") }.tag(Tab.explore)

            SiteScreen(title: "Orders", path: "/iphone?shop=\(orderShop)")
                .tabItem { Label("Orders", systemImage: "bag") }.tag(Tab.orders)
            SiteScreen(title: "My Shop", path: "/iphone?view=owner")
                .tabItem { Label("My Shop", systemImage: "person.crop.square") }.tag(Tab.owner)
        }
        .tint(Color(red: 0.13, green: 0.31, blue: 0.25))
        .task { await loadShops() }
        .fullScreenCover(item: $tour) { route in
            NavigationStack {
                BrowserPage(url: Site.url(route.path))
                    .navigationTitle(route.title)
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
        return results.filter {
            [$0.pastry.en, $0.pastry.fa, $0.bakery.en, $0.bakery.fa].contains { $0.localizedCaseInsensitiveContains(term) }
        }
    }

    private func openOrders(_ bakery: Bakery) { orderShop = bakery.slug; tab = .orders }

    private func showShelf(_ result: PastryResult) {
        var path = URLComponents()
        path.path = result.bakery.path
        path.queryItems = [URLQueryItem(name: "shelf", value: result.shelf)]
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

    private func pastryRow(_ result: PastryResult) -> some View {
        HStack(spacing: 12) {
            if !result.pastry.thumb.isEmpty {
                AsyncImage(url: Site.url(result.pastry.thumb)) { image in image.resizable().scaledToFill() }
                    placeholder: { Color.secondary.opacity(0.12) }
                    .frame(width: 65, height: 65).clipShape(.rect(cornerRadius: 10))
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(result.pastry.name).font(.headline)
                Text(result.bakery.en).foregroundStyle(.secondary)
                if let cents = result.pastry.priceCents {
                    Text("\((Double(cents) / 100).formatted(.currency(code: "CAD"))) / \(result.pastry.unit)")
                }
            }
            Spacer()
            Image(systemName: "chevron.forward").foregroundStyle(.secondary)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct BakeryCard: View {
    let bakery: Bakery
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            GeometryReader { proxy in
                if let image = bakery.image {
                    AsyncImage(url: Site.url(image)) { loaded in loaded.resizable().scaledToFill() }
                        placeholder: { placeholder }
                        .frame(width: proxy.size.width, height: proxy.size.height).clipped()
                } else { placeholder }
            }.frame(height: 165)
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(bakery.en).font(.title2.bold())
                    Text(bakery.fa).foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: "chevron.forward")
            }.padding()
        }
        .background(Color(uiColor: .secondarySystemBackground))
        .clipShape(.rect(cornerRadius: 16))
    }

    private var placeholder: some View {
        Rectangle().fill(Color(red: 0.13, green: 0.31, blue: 0.25))
            .overlay { Image(systemName: "storefront").font(.system(size: 45, weight: .light)).foregroundStyle(.white) }
    }
}

struct BakeryView: View {
    let bakery: Bakery
    let tour: (String, String) -> Void
    let order: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                BakeryCard(bakery: bakery)
                if !bakery.address.isEmpty { Label(bakery.address, systemImage: "mappin.and.ellipse") }
                if !bakery.hours.isEmpty { Label(bakery.hours, systemImage: "clock") }
                Button { tour("Shelf Tour", "\(bakery.path)?shelf") } label: {
                    Label("Shelf Tour", systemImage: "square.grid.2x2").frame(maxWidth: .infinity)
                }.buttonStyle(.borderedProminent)
                Button { tour("Free Tour", bakery.path) } label: {
                    Label("Free Tour", systemImage: "figure.walk").frame(maxWidth: .infinity)
                }.buttonStyle(.bordered)
                Button(action: order) {
                    Label("Order from this bakery", systemImage: "bag").frame(maxWidth: .infinity)
                }.buttonStyle(.bordered)
                ShareLink(item: Site.url(bakery.path)) { Label("Share shop", systemImage: "square.and.arrow.up") }
            }
            .frame(maxWidth: 620).padding().frame(maxWidth: .infinity)
        }
        .navigationTitle(bakery.en).navigationBarTitleDisplayMode(.inline)
    }
}
