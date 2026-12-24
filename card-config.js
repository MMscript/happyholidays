// Konfiguracja gry — zdjęcia graczy, podpisy oraz kartka świąteczna

window.GAME_CONFIG = {
  player: {
    name: "MIKO",
    imagePath: "assets/ja.jpg",
    santaHat: true,
  },

  enemies: [
    {
      name: "ROBERTO",
      imagePath: "assets/ziomek1.jpg",
      color: "#ff5c7c",
      catchLine: "Złapał Cię ROBERTO! 😎",
    },
    {
      name: "MYSTERNYBISTOLO",
      imagePath: "assets/ziomek2.jpg",
      color: "#38bdf8",
      catchLine: "Złapał Cię MYSTERNYBISTOLO! 😁",
    },
    {
      name: "KAMYK",
      imagePath: "assets/ziomek3.jpg",
      color: "#fbbf24",
      catchLine: "KAMYK dorwał Cię z mikrofonem! 🎤",
    },
    {
      name: "WOJTAZ",
      imagePath: "assets/ziomek4.jpg",
      color: "#a78bfa",
      catchLine: "WOJTAZ Cię pobłogosławił… i złapał! 😇",
    },
    {
      name: "JACEK",
      imagePath: "assets/ziomek5.jpg",
      color: "#34d399",
      catchLine: "Złapał Cię JACEK! 😜",
    },
  ],

  card: {
    imagePath: "assets/kartka.jpg",
    showTextWithImage: false,
    badge: "WESOŁYCH ŚWIĄT! 🎄",
    title: "Udało Ci się uciec!",
    message: "",
    signature: "",
    footerNote: "",
  },
};
