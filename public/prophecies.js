// Dagens Mariah-dom: en spådom per spelare och dag.
// Samma dag + samma spelare ger alltid samma dom, så båda ser samma sak.
// Varje dom kan peka ut en plats (nycklarna i PLACES i app.js). Hör man låten just där
// har profetian slagit in. Domar utan plats kan inte slå in.
(() => {
  const PROPHECIES = [
    ["Idag lurar Mariah i en mataffär nära dig 🛒", "mat"],
    ["Stjärnorna säger: undvik alla gallerians högtalare idag 🏬", "butik"],
    ["En kollega kommer att nynna på den. Var redo 💼", "jobb"],
    ["Radion är farlig mellan 16 och 18 idag 📻", "radio"],
    ["Mariah har ögonen på dig. Hon vet var du handlar mat 👀", "mat"],
    ["Idag är en tyst dag. Kanske… 🤫", null],
    ["Någon i din närhet har den som ringsignal 📱", "annat"],
    ["Fjärilarna viskar: håll dig borta från Spotify-listor 🦋", "stream"],
    ["En julfest närmar sig. Mariah också 🎉", "fest"],
    ["Ta med hörlurar med brusreducering idag 🎧", null],
    ["Visseltonen kommer när du minst anar det 🎤", null],
    ["Bilradion är din fiende idag 🚗", "bil"],
    ["Dagens lyckoplats: hemma under en filt 🛋️", null],
    ["Mariah har bokat in sig på ditt gym idag 🏋️", "annat"],
    ["En reklamfilm kommer att lura dig ikväll 📺", "tv"],
    ["Idag skyddas du av julens änglar… tills klockan 15 😇", null],
    ["Klappjakten blir farlig. Mariah spelas i varje butik 🎁", "butik"],
    ["Någon kommer att säga ”It's time!” till dig idag ⏰", null],
    ["Spådomen är oklar. Mariah gömmer sig i dimman 🌫️", null],
    ["Stanna inte för länge på kaféet idag ☕", "annat"],
    ["Din motståndare har tur idag. Du behöver mer 🍀", null],
    ["Mariah sänder via ICA:s högtalare kl 17:12 exakt 🛒", "mat"],
    ["Spotify har en plan för dig idag. Lita inte på shuffle 🎧", "stream"],
    ["Julmusiken på jobbet kommer att svika dig 💼", "jobb"],
    ["Skyddande kraft: Wham! tar fokus från Mariah idag 🎄", null],
    ["Mariah dyker upp i en julfilm på TV ikväll 📺", "tv"],
    ["Undvik pepparkaksbak med radion på 🍪", "radio"],
    ["Stjärnorna lovar inget. Mariah lovar allt 💋", null],
    ["En taxi, ett väntrum eller en hiss. Någon av dem spelar den 🛗", "annat"],
    ["Idag är du nästan osynlig för Mariah. Nästan 🫥", null],
    ["Bilturen hem blir en Mariah-tur 🚗", "bil"],
    ["Mariah har bjudit in sig själv till din julfest 🎉", "fest"],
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

  /** Dagens dom för en spelare: { text, place } (place kan vara null). */
  window.mariahProphecy = (isoDate, player) => {
    const i = hash(`${isoDate}:${player}`) % PROPHECIES.length;
    // Se till att spelarna inte får samma dom samma dag
    const other = hash(`${isoDate}:${player === "p1" ? "p2" : "p1"}`) % PROPHECIES.length;
    const [text, place] = PROPHECIES[player === "p2" && i === other ? (i + 1) % PROPHECIES.length : i];
    return { text, place };
  };
})();
