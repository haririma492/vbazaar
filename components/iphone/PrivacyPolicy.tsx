import "./iphone.css";

export default function PrivacyPolicy() {
  return <main className="vb-iphone" dir="ltr" lang="en">
    <header className="vb-iphone-header">
      <h1>VBazaar Privacy Policy</h1>
      <p>Olgoo Enterprise Services Inc. · December 10, 2026</p>
    </header>
    <section>
      <h2>Browsing, sign-in and orders</h2>
      <p>You can explore the bakeries and their tours as a guest. To send an order, you enter a phone number and verify it by text message. Twilio Verify processes the phone number and verification code. VBazaar keeps a protected identifier derived from the number, its last four digits and an account ID. A cookie keeps you signed in.</p>
      <p>VBazaar stores what you order, your pickup or delivery choice, the details you enter, and the messages you exchange with the bakery. The bakery you order from can see that information and use it to respond and fulfill your order. If you enter a delivery address, phone number or other contact information in an order or chat, the bakery can see it. You arrange payment with the bakery using its own payment method.</p>
    </section>
    <section>
      <h2>Bakeries and photos</h2>
      <p>Store applications ask for a contact name, email address, phone number and business information so Olgoo can review the application and respond. Store owners can send tour-update requests and upload product or shelf photos. Published photos and catalogue information become visible to shoppers. Camera and photo access are used when a store owner chooses to take or upload a photo.</p>
    </section>
    <section>
      <h2>Usage statistics and diagnostics</h2>
      <p>VBazaar uses browser storage for your session and basket. We use visit statistics such as a session identifier, pages viewed, time on a page, scroll depth, referrers, campaign tags and clicks to understand how people use VBazaar. The service uses network information such as an IP address, browser details and an approximate country to count visits and operate the service. Error reports can include the page address, error message and technical details.</p>
    </section>
    <section>
      <h2>Data use and service providers</h2>
      <p>Olgoo uses this information to operate, secure and improve VBazaar, verify sign-ins, deliver orders and messages, respond to requests and maintain storefronts. Railway provides hosting, Cloudflare provides storage and delivery services, and Twilio provides text verification. A bakery handles any payment or delivery information you provide outside VBazaar under its own practices.</p>
    </section>
    <section>
      <h2>Access, correction and deletion</h2>
      <p>In the iPhone app, open Orders, sign in, and go to Account settings → Delete account. This removes your VBazaar shopper profile and the order requests and chats associated with it. Contact us to request access, correction or deletion of store application information, or to ask about data held by a service provider. We keep store and service records as needed to operate VBazaar, respond to requests, resolve disputes and meet applicable legal obligations.</p>
      <p>Privacy contact <a href="mailto:admin@olgoo.com">admin@olgoo.com</a> · <a href="tel:+14168001418">+1 416 800 1418</a></p>
    </section>
    <footer><a href="/iphone">Back to Orders</a></footer>
  </main>;
}
