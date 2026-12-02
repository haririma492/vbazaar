// The Terms of Service on the main page, under the sample stores (owner, 2026-12-02). Plain wording, the same
// four points in both languages; the page says nothing else about the terms.
type Lang = "fa" | "en";

const TERMS = {
  fa: {
    title: "شرایط خدمات",
    items: [
      ["تور مجازی و ویجت", "فیلم‌برداری حدود ۱۰ دقیقه طول می‌کشد. در عرض چند روز پس از فیلم‌برداری، بازار مجازی یک پیوند خصوصی به تور مجازی فروشگاه و یک خط کد (ویجت) برای افزودن به وب‌سایت فروشگاه می‌فرستد تا مشتریان هم بتوانند به‌صورت مجازی وارد فروشگاه شوند."],
      ["راه‌اندازی بخش شیرینی‌فروشی", "بازار مجازی انتظار دارد بخش شیرینی‌فروشی بازار مجازی پس از کریسمس راه‌اندازی شود. فروشگاهی فهرست می‌شود که تورهایش را بازار مجازی بررسی کرده باشد و صاحبش تأیید کرده باشد که می‌خواهد بپیوندد."],
      ["عضویت", "به‌عنوان عضو، مستقیماً با مشتریان در سفارش‌ها، پرداخت‌ها و تحویل کار می‌کنید. برای پشتیبانی، بازار مجازی می‌تواند با شریک پرداخت خود، «Link»، و پورتال DoorDash کمک کند. عضویت هزینهٔ ماهانهٔ ثابتی دارد که با هم توافق می‌شود."],
      ["استفادهٔ رایگان، بدون تعهد", "تور مجازی و ویجت وب‌سایت، چه عضو شوید چه نه، رایگان است و هیچ تعهدی ندارد."],
    ] as const,
  },
  en: {
    title: "Terms of Service",
    items: [
      ["Virtual tour and widget", "Filming takes about 10 minutes. Within a couple of days of filming, Virtual Bazaar sends the store a private link to its virtual tour, plus a single line of code (a widget) to add to its website, so customers can also step into the store virtually."],
      ["Pastry section launch", "Virtual Bazaar expects its pastry section to launch after Christmas. A store is listed only after Virtual Bazaar has reviewed its tours and the owner has confirmed they would like to join."],
      ["Membership", "As a member, you work directly with customers on orders, payments and delivery. For support, Virtual Bazaar can help with its payment partner, Link, and its portal to DoorDash. Membership is a fixed monthly fee, agreed together."],
      ["Free use, no obligation", "The virtual tour and website widget are free to use whether or not the store joins, with no obligation."],
    ] as const,
  },
} as const;

export default function Terms({ lang }: { lang: Lang }) {
  const t = TERMS[lang];
  return (
    <section id="terms" className="vb-terms" aria-labelledby="vb-terms-h">
      <h2 id="vb-terms-h">{t.title}</h2>
      <ol>
        {t.items.map(([head, body]) => (
          <li key={head}><b>{head}</b><p>{body}</p></li>
        ))}
      </ol>
    </section>
  );
}
