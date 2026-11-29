// Dagens Mariah-dom: en spådom per spelare och dag.
// Samma dag + samma spelare ger alltid samma dom, så båda ser samma sak.
(() => {
  const PROPHECIES = [
    "Idag lurar Mariah i en mataffär nära dig 🛒",
    "Stjärnorna säger: undvik alla galleriors högtalare idag 🏬",
    "En kollega kommer att nynna på den. Var redo 💼",
    "Radion är farlig mellan 16 och 18 idag 📻",
    "Mariah har ögonen på dig. Hon vet var du handlar 👀",
    "Idag är en tyst dag. Kanske… 🤫",
    "Någon i din närhet har den som ringsignal 📱",
    "Fjärilarna viskar: håll dig borta från Spotify-listor 🦋",
    "En julfest närmar sig. Mariah också 🎉",
    "Ta med hörlurar med brusreducering idag 🎧",
    "Visseltonen kommer när du minst anar det 🎤",
    "Bilradion är din fiende idag 🚗",
    "Dagens lyckoplats: hemma under en filt 🛋️",
    "Mariah har bokat in sig på ditt gym idag 🏋️",
    "En reklamfilm kommer att lura dig ikväll 📺",
    "Idag skyddas du av julens änglar… tills klockan 15 😇",
    "Klappjakten blir farlig. Mariah spelas i varje butik 🎁",
    "Någon kommer att säga ”It's time!” till dig idag ⏰",
    "Spådomen är oklar. Mariah gömmer sig i dimman 🌫️",
    "Stanna inte för länge på kaféet idag ☕",
    "Din motståndare har tur idag. Du behöver mer 🍀",
    "Mariah sänder via ICA:s högtalare kl 17:12 exakt 🛒",
    "Idag är en bra dag att lyssna på podd istället 🎙️",
    "Julmusiken på jobbet kommer att svika dig 💼",
    "Skyddande kraft: Wham! tar fokus från Mariah idag 🎄",
    "Mariah tittar förbi i din flöde på sociala medier 📲",
    "Undvik pepparkaksbak med radio på 🍪",
    "Stjärnorna lovar inget. Mariah lovar allt 💋",
    "En taxi, ett väntrum eller en hiss. Någon av dem spelar den 🛗",
    "Idag är du nästan osynlig för Mariah. Nästan 🫥",
    "En barnkör kommer att framföra den. Fly om du kan 🎶",
    "Mariah har bjudit in sig själv till din julfest 🎉",
  ];

  // Enkel, stabil hash av en sträng (FNV-1a)
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  window.mariahProphecy = (isoDate, player) => {
    const i = hash(`${isoDate}:${player}`) % PROPHECIES.length;
    // Se till att spelarna inte får samma dom samma dag
    const other = hash(`${isoDate}:${player === "p1" ? "p2" : "p1"}`) % PROPHECIES.length;
    return PROPHECIES[player === "p2" && i === other ? (i + 1) % PROPHECIES.length : i];
  };
})();
