/**
 * Product copy for the seed and for the one-time update of existing databases
 * (src/migration-scripts/20261225-product-data.ts). After that, texts are
 * edited in the admin. Facts come from the website content (apps/web/src/content);
 * the alcohol content is the one printed on the tincture labels.
 *
 * Tinctures: no health claims (Health Claims Regulation (EC) 1924/2006).
 */
export type ProductText = {
  title: string;
  subtitle: string;
  description: string;
  metadata?: Record<string, string>;
};

const KIT_CONTENTS = "Ein fertig besiedelter Substratblock im Karton. Du brauchst nur noch ein Messer und eine Sprühflasche.";

const SUPPLEMENT_NOTE =
  "Bitte nicht mehr als die empfohlene Menge nehmen und außerhalb der Reichweite von kleinen Kindern aufbewahren. Die Tinktur ist ein Nahrungsergänzungsmittel und kein Ersatz für eine ausgewogene Ernährung.";

export const PRODUCT_TEXTS = {
  "lions-mane": {
    title: "Lion's Mane",
    subtitle: "Hericium erinaceus",
    description:
      "Auf Deutsch Igelstachelbart. Mild, leicht süßlich und ein bisschen wie Meeresfrüchte. Wir frittieren ihn am liebsten zu Nuggets, in Butter gebraten ist er aber auch super.",
  },
  pioppino: {
    title: "Pioppino",
    subtitle: "Cyclocybe aegerita",
    description:
      "Unser Lieblingspilz. Er schmeckt nach Wald und bleibt beim Kochen knackig. Wir essen ihn am liebsten auf Pizza und Pasta.",
  },
  "black-pearl-auster": {
    title: "Black Pearl",
    subtitle: "Pleurotus ostreatus",
    description:
      "Unser Pilz für den Winter, eine Kreuzung aus Austernpilz und Kräuterseitling. Stiel und Kappe sind beide zart, und auf dem Grill macht er sich auch gut.",
  },
  "white-pearl-auster": {
    title: "White Pearl",
    subtitle: "Pleurotus ostreatus",
    description:
      "Unsere Lieblingsvariante vom klassischen Austernpilz. Mild und leicht nussig, passt in die Pfanne, ins Risotto und in Saucen.",
  },
  "lions-mane-growkit": {
    title: "Lion's Mane Growkit",
    subtitle: "Hericium erinaceus",
    description:
      "Der Lion's Mane braucht etwas mehr Geduld als Austernpilze, dafür sieht kein anderer Pilz so aus. Er schmeckt mild und ein bisschen nach Meeresfrüchten. In Butter braten oder panieren und Nuggets draus machen.",
    metadata: {
      schwierigkeit: "Braucht etwas Geduld",
      erste_ernte: "nach 2–3 Wochen",
      temperatur: "16–20 °C",
      inhalt: KIT_CONTENTS,
      pflege:
        "Stell das Kit eher kühl und hell, aber nicht in die Sonne. Zwei- bis dreimal am Tag besprühen.",
      ernte: "Vorsichtig abdrehen, wenn die Stacheln 1 bis 2 cm lang und noch schön weiß sind.",
    },
  },
  "white-pearl-growkit": {
    title: "White Pearl Growkit",
    subtitle: "Pleurotus ostreatus",
    description:
      "Ein klassischer weißer Austernpilz und sehr unkompliziert. Er bringt viel Ertrag und nimmt dir auch mal ein vergessenes Sprühen nicht übel. Schmeckt mild und leicht nussig, zum Beispiel in Risotto oder Pasta.",
    metadata: {
      schwierigkeit: "Sehr unkompliziert, auch gut zum Verschenken",
      erste_ernte: "nach 1–2 Wochen",
      temperatur: "12–24 °C",
      inhalt: KIT_CONTENTS,
      pflege:
        "Zwei- bis dreimal am Tag besprühen und ab und zu lüften. Bekommt er zu wenig frische Luft, bildet er lange Stiele, und die sind etwas zäher.",
    },
  },
  "rosenseitling-growkit": {
    title: "Rosenseitling Growkit",
    subtitle: "Pleurotus djamor",
    description:
      "Rosa, schnell und super für den Anfang. Oft siehst du schon nach 2 bis 4 Tagen die ersten kleinen Pilze. Knusprig angebraten schmecken sie fast wie Speck. Im Winter verschicken wir das Kit nicht, weil das Myzel unter 10 °C stirbt.",
    metadata: {
      schwierigkeit: "Perfekt für den Anfang",
      erste_ernte: "nach 1–2 Wochen",
      temperatur: "bis zu 28 °C",
      inhalt: KIT_CONTENTS,
      pflege:
        "Zwei- bis dreimal am Tag besprühen und warm stellen, nie unter 10 °C. Schau jeden Tag nach, er wächst wirklich schnell. Wartest du zu lange, musst du Sporen aufwischen.",
    },
  },
  "lions-mane-tinktur": {
    title: "Lion's Mane Tinktur 50 ml",
    subtitle: "Hericium erinaceus",
    description:
      "Ein Doppelextrakt aus Lion's Mane, auf Deutsch Igelstachelbart. Wir züchten die Pilze selbst und nehmen nur den Fruchtkörper. Erst ziehen sie in Alkohol, dann in heißem Wasser. Am Ende mischen wir beides und füllen es von Hand ab.",
    metadata: {
      inhalt: "50 ml in der Pipettenflasche. Alkohol: 25 % vol.",
      einnahme: `1 bis 2 Pipetten am Tag. ${SUPPLEMENT_NOTE}`,
    },
  },
  "reishi-cordyceps-tinktur": {
    title: "Reishi-Cordyceps Tinktur 50 ml",
    subtitle: "Ganoderma lucidum & Cordyceps militaris",
    description:
      "Zwei Pilze in einer Flasche. Reishi schmeckt herb und holzig, Cordyceps eher erdig. Wir nehmen nur den Fruchtkörper. Erst ziehen die Pilze in Alkohol, dann in heißem Wasser. Am Ende mischen wir beides und füllen es von Hand ab.",
    metadata: {
      inhalt: "50 ml in der Pipettenflasche. Alkohol: 35 % vol.",
      einnahme: `1 bis 2 Pipetten am Tag. ${SUPPLEMENT_NOTE}`,
    },
  },
  // Created in the admin, not part of the seed
  "getrockneter-pilz-mix": {
    title: "Getrockneter Pilz-Mix",
    subtitle: "Verschiedene getrocknete Austernpilze",
    description:
      "Kurz in warmem Wasser einweichen und dann rein in Suppen, Saucen oder Risotto. Das Einweichwasser nicht wegkippen, da steckt viel Geschmack drin.",
  },
} satisfies Record<string, ProductText>;
