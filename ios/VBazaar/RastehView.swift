import SwiftUI
import UIKit

enum BazaarPalette {
    static let paper = adaptive(0xf8f3e9, dark: 0x171d18)
    static let surface = adaptive(0xfffbf3, dark: 0x222b24)
    static let ink = adaptive(0x193128, dark: 0xf7f1e5)
    static let muted = adaptive(0x58665b, dark: 0xb3bdad)
    static let border = adaptive(0xe6dcc9, dark: 0x3a483c)
    static let softGreen = adaptive(0xe4eddf, dark: 0x2b4737)
    static let forest = solid(0x173d30)
    static let pine = solid(0x245746)
    static let saffron = solid(0xf1c784)
    static let ivory = solid(0xfff8e9)
    static let accent = adaptive(0x245746, dark: 0xe8c487)

    private static func solid(_ hex: UInt32) -> Color { Color(uiColor: uiColor(hex)) }

    private static func adaptive(_ hex: UInt32, dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in uiColor(traits.userInterfaceStyle == .dark ? dark : hex) })
    }

    private static func uiColor(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
                blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
}

struct BazaarArch: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addQuadCurve(to: CGPoint(x: rect.midX, y: rect.minY),
                          control: CGPoint(x: rect.minX, y: rect.minY + rect.height * 0.24))
        path.addQuadCurve(to: CGPoint(x: rect.maxX, y: rect.midY),
                          control: CGPoint(x: rect.maxX, y: rect.minY + rect.height * 0.24))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        return path
    }
}

struct RastehView: View {
    let bakeries: [Bakery]
    @Binding var search: String
    let matches: [PastryResult]
    let shopMatches: [Bakery]
    let loaded: Bool
    let searchIncomplete: Bool
    let openShelf: (PastryResult) -> Void
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .largeTitle) private var titleSize = 43.0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 19) {
                brand
                header
                searchField
                if search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    shopGrid
                 } else {
                    if !shopMatches.isEmpty {
                        Text("Stores · فروشگاه‌ها").font(.system(.title2, design: .serif)).accessibilityAddTraits(.isHeader)
                        ForEach(shopMatches) { bakery in
                            NavigationLink(value: bakery) { BakeryCard(bakery: bakery) }.buttonStyle(.plain)
                        }
                    }
                    if !loaded {
                        ProgressView("Searching products…").frame(maxWidth: .infinity)
                    } else if matches.isEmpty && shopMatches.isEmpty && !searchIncomplete {
                        ContentUnavailableView.search(text: search)
                    }
                    if loaded && searchIncomplete {
                        Text("Some products could not be loaded. Pull down to retry.").font(.footnote).foregroundStyle(BazaarPalette.muted)
                    }
                    if !matches.isEmpty {
                        Text("Products · محصولات").font(.system(.title2, design: .serif)).accessibilityAddTraits(.isHeader)
                        ForEach(matches) { result in
                            Button { openShelf(result) } label: { pastryRow(result) }.buttonStyle(.plain)
                        }
                    }
                }
            }
            .frame(maxWidth: 700)
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 25)
            .frame(maxWidth: .infinity)
        }
        .foregroundStyle(BazaarPalette.ink)
        .scrollDismissesKeyboard(.interactively)
        .background(BazaarPalette.paper.ignoresSafeArea())
        .accessibilityIdentifier("rasteh")
    }

    private var brand: some View {
        HStack(spacing: 8) {
            BazaarArch().stroke(BazaarPalette.accent, style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
                .frame(width: 15, height: 19).accessibilityHidden(true)
            Text("VBazaar").font(.system(.title3, design: .serif, weight: .semibold))
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("راستهٔ شیرینی ایرانی")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(BazaarPalette.saffron)
                .environment(\.layoutDirection, .rightToLeft)
            Text("Iranian Pastry\nRasteh")
                .font(.system(size: titleSize, weight: .regular, design: .serif))
                .lineSpacing(-3)
                .foregroundStyle(BazaarPalette.ivory)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.horizontal, 23)
        .padding(.vertical, 23)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(alignment: .trailing) {
            ZStack(alignment: .trailing) {
                LinearGradient(colors: [BazaarPalette.forest, BazaarPalette.pine], startPoint: .bottomLeading, endPoint: .topTrailing)
                ZStack {
                    ForEach(0..<3) { index in
                        BazaarArch().stroke(BazaarPalette.saffron.opacity(0.20), lineWidth: 1)
                            .padding(CGFloat(index) * 11)
                    }
                }
                .frame(width: 145, height: 142)
                .offset(x: 27, y: 28)
            }
            .accessibilityHidden(true)
        }
        .clipShape(.rect(cornerRadius: 23))
    }

    private var searchField: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass").foregroundStyle(BazaarPalette.muted).accessibilityHidden(true)
            TextField("Search stores or products · جستجو", text: $search)
                .accessibilityIdentifier("pastry-search")
                .textInputAutocapitalization(.never)
                .submitLabel(.search)
            if !search.isEmpty {
                Button { search = "" } label: { Image(systemName: "xmark.circle.fill").padding(5) }
                    .accessibilityLabel("Clear search")
            }
        }
        .padding(.horizontal, 15)
        .frame(minHeight: 50)
        .background(BazaarPalette.surface, in: .rect(cornerRadius: 15))
        .overlay { RoundedRectangle(cornerRadius: 15).strokeBorder(BazaarPalette.border) }
    }

    private var shopGrid: some View {
        VStack(alignment: .leading, spacing: 11) {
            Text("Bakeries").font(.system(.title2, design: .serif, weight: .semibold)).accessibilityAddTraits(.isHeader)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .top), count: typeSize.isAccessibilitySize ? 1 : 2), spacing: 12) {
                ForEach(bakeries) { bakery in
                    NavigationLink(value: bakery) { BakeryCard(bakery: bakery) }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("visit-\(bakery.slug)")
                }
            }
        }
    }

    private func pastryRow(_ result: PastryResult) -> some View {
        HStack(spacing: 13) {
            AsyncImage(url: result.pastry.thumb.isEmpty ? nil : Site.url(result.pastry.thumb)) { phase in
                if let image = phase.image { image.resizable().scaledToFill() }
                else { Image(result.bakery.cover).resizable().scaledToFill() }
            }
            .frame(width: 68, height: 68)
            .clipped()
            .clipShape(.rect(cornerRadius: 11))
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                if !result.pastry.en.isEmpty { Text(result.pastry.en).font(.headline) }
                if !result.pastry.fa.isEmpty { Text(result.pastry.fa).font(.subheadline) }
                Text("\(result.bakery.en) · \(result.bakery.fa)").font(.subheadline).foregroundStyle(BazaarPalette.muted)
                if let cents = result.pastry.priceCents {
                    Text("\((Double(cents) / 100).formatted(.currency(code: "CAD"))) / \(result.pastry.unit)")
                        .font(.footnote.weight(.semibold))
                }
            }
            Spacer(minLength: 3)
            Image(systemName: "chevron.forward").font(.caption.weight(.semibold)).foregroundStyle(BazaarPalette.accent)
        }
        .padding(10)
        .background(BazaarPalette.surface, in: .rect(cornerRadius: 15))
        .overlay { RoundedRectangle(cornerRadius: 15).strokeBorder(BazaarPalette.border) }
        .accessibilityHint("Open this pastry’s shelf in the Free Tour")
    }
}

private struct BakeryPhoto: View {
    let bakery: Bakery
    let height: CGFloat

    var body: some View {
        GeometryReader { geometry in
            AsyncImage(url: bakery.image.flatMap { $0.isEmpty ? nil : Site.url($0) }) { phase in
                if let image = phase.image { image.resizable().scaledToFill() }
                else { Image(bakery.cover).resizable().scaledToFill() }
            }
            .frame(width: geometry.size.width, height: geometry.size.height)
            .clipped()
        }
        .frame(height: height)
        .accessibilityHidden(true)
    }
}

private struct BakeryLogo: View {
    let bakery: Bakery
    var body: some View {
        if let logo = bakery.logo, !logo.isEmpty {
            AsyncImage(url: Site.url(logo)) { phase in
                if let image = phase.image { image.resizable().scaledToFit() }
            }
            .frame(width: 72, height: 48)
            .padding(5)
            .background(.white, in: .rect(cornerRadius: 9))
            .accessibilityLabel("\(bakery.en) logo")
        }
    }
}

private struct BakeryCard: View {
    let bakery: Bakery

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            BakeryPhoto(bakery: bakery, height: 138)
                .overlay(alignment: .topLeading) { BakeryLogo(bakery: bakery).padding(8) }
            HStack(alignment: .center, spacing: 6) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(bakery.en).font(.system(.headline, design: .serif)).foregroundStyle(BazaarPalette.ink)
                    Text(bakery.fa).font(.footnote).foregroundStyle(BazaarPalette.muted)
                }
                Spacer(minLength: 2)
                Image(systemName: "arrow.up.right")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(BazaarPalette.accent)
                    .frame(width: 26, height: 26)
                    .background(BazaarPalette.softGreen, in: .circle)
                    .accessibilityHidden(true)
            }
            .padding(11)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background(BazaarPalette.surface)
        .clipShape(.rect(cornerRadius: 17))
        .overlay { RoundedRectangle(cornerRadius: 17).strokeBorder(BazaarPalette.border) }
        .accessibilityElement(children: .combine)
    }
}

struct BakeryView: View {
    let bakery: Bakery
    let tour: (String, String) -> Void
    let order: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                BakeryPhoto(bakery: bakery, height: 254)
                    .overlay(alignment: .bottomLeading) {
                        VStack(alignment: .leading, spacing: 5) {
                            Text(bakery.fa).font(.subheadline.weight(.semibold)).foregroundStyle(BazaarPalette.saffron)
                            Text(bakery.en).font(.system(.largeTitle, design: .serif)).foregroundStyle(BazaarPalette.ivory)
                                .accessibilityAddTraits(.isHeader)
                        }
                        .padding(18)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background {
                            LinearGradient(colors: [.clear, .black.opacity(0.90)], startPoint: .top, endPoint: .bottom)
                        }
                    }
                    .overlay(alignment: .topLeading) { BakeryLogo(bakery: bakery).padding(12) }
                    .clipShape(.rect(cornerRadius: 20))
                if !bakery.address.isEmpty { Label(bakery.address, systemImage: "mappin.and.ellipse").foregroundStyle(BazaarPalette.muted) }
                if !bakery.hours.isEmpty { Label(bakery.hours, systemImage: "clock").foregroundStyle(BazaarPalette.muted) }
                VStack(spacing: 9) {
                    tourLink("Free Tour", detail: "Walk inside the bakery", icon: "figure.walk", path: bakery.path, prominent: true)
                    tourLink("Shelf Tour", detail: "Browse pastries by display", icon: "square.grid.2x2", path: "\(bakery.path)?shelf", prominent: false)
                }
                Button(action: order) {
                    Label("Order from this bakery", systemImage: "bag")
                        .font(.headline)
                        .frame(maxWidth: .infinity, minHeight: 46)
                        .background(BazaarPalette.softGreen, in: .rect(cornerRadius: 13))
                }.buttonStyle(.plain).foregroundStyle(BazaarPalette.ink)
            }
            .frame(maxWidth: 620)
            .padding(19)
            .frame(maxWidth: .infinity)
        }
        .background(BazaarPalette.paper.ignoresSafeArea())
        .navigationTitle(bakery.en)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.visible, for: .navigationBar)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                ShareLink(item: Site.url(bakery.path)) { Label("Share shop", systemImage: "square.and.arrow.up") }
            }
        }
    }

    private func tourLink(_ name: String, detail: String, icon: String, path: String, prominent: Bool) -> some View {
        Button { tour(name, path) } label: {
            HStack(spacing: 13) {
                Image(systemName: icon).font(.title3).frame(width: 38, height: 38)
                    .background(prominent ? .white.opacity(0.14) : BazaarPalette.softGreen, in: .circle)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(name).font(.headline)
                    Text(detail).font(.subheadline).foregroundStyle(prominent ? BazaarPalette.ivory.opacity(0.86) : BazaarPalette.muted)
                }
                Spacer()
                Image(systemName: "arrow.right").accessibilityHidden(true)
            }
            .padding(12)
            .foregroundStyle(prominent ? BazaarPalette.ivory : BazaarPalette.ink)
            .background(prominent ? BazaarPalette.forest : BazaarPalette.surface, in: .rect(cornerRadius: 15))
            .overlay { RoundedRectangle(cornerRadius: 15).strokeBorder(prominent ? .clear : BazaarPalette.border) }
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(prominent ? "free-tour" : "shelf-tour")
    }
}
