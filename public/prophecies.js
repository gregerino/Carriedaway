// Dagens Mariah-dom: en spådom per spelare och dag.
// Samma dag + samma spelare ger alltid samma dom, så båda ser samma sak.
// Varje dom pekar ut exakt en av platsknapparna (nycklarna i PLACES i app.js och api/hits.js).
// Hör man låten och väljer just den knappen har profetian slagit in.
(() => {
  const PROPHECIES = [
    // 🛒 Mataffär
    ["Idag lurar Mariah i en mataffär nära dig 🛒", "mat"],
    ["Mariah sänder via ICA:s högtalare kl 17:12 exakt 🛒", "mat"],
    ["Mariah gömmer sig mellan mjölken och pepparkakorna 🥛", "mat"],
    ["Storhandla inte idag. Mariah väntar vid kassan 🛒", "mat"],
    // 📻 Radio
    ["Radion är farlig mellan 16 och 18 idag 📻", "radio"],
    ["Undvik pepparkaksbak med radion på 🍪", "radio"],
    ["Varje radiokanal har Mariah i rotationen idag 📻", "radio"],
    ["Radiopratarens ”och nu en riktig klassiker” betyder fara 📻", "radio"],
    // 🎧 Spotify
    ["Fjärilarna viskar: håll dig borta från Spotify-listor 🦋", "stream"],
    ["Spotify har en plan för dig idag. Lita inte på shuffle 🎧", "stream"],
    ["Någon delar en julspellista med dig. Gissa vem som ligger etta 🎧", "stream"],
    ["Autoplay är inte din vän idag 🎧", "stream"],
    // 💼 Jobbet / skolan
    ["En kollega kommer att nynna på den. Var redo 💼", "jobb"],
    ["Julmusiken på jobbet kommer att svika dig 💼", "jobb"],
    ["Fikarummet är farligt idag. Någon har en högtalare ☕", "jobb"],
    ["Någon på kontoret eller i skolan har den på repeat 💼", "jobb"],
    // 🎉 Fest
    ["En julfest närmar sig. Mariah också 🎉", "fest"],
    ["Mariah har bjudit in sig själv till din julfest 🎉", "fest"],
    ["Någon tar över musiken på festen. Det slutar som du tror 🎉", "fest"],
    ["Glöggminglet ikväll har en hemlig gäst 🍷", "fest"],
    // 🚗 Bilen
    ["Bilradion är din fiende idag 🚗", "bil"],
    ["Bilturen hem blir en Mariah-tur 🚗", "bil"],
    ["Den som kör väljer musiken. Och den som kör älskar Mariah 🚗", "bil"],
    ["Taxin hem har julmusik på hög volym 🚕", "bil"],
    // 📺 TV
    ["En reklamfilm kommer att lura dig ikväll 📺", "tv"],
    ["Mariah dyker upp i en julfilm på TV ikväll 📺", "tv"],
    ["Love Actually går på TV. Du vet vad som händer 📺", "tv"],
    ["Ett julprogram på TV har gömt Mariah i pausen 📺", "tv"],
    // 🏬 Butik
    ["Stjärnorna säger: undvik gallerians högtalare idag 🏬", "butik"],
    ["Klappjakten blir farlig. Mariah spelas i varje butik 🎁", "butik"],
    ["Provrummen har Mariah i högtalarna idag 👗", "butik"],
    ["Kön i klädbutiken blir lång. Och musikalisk 🏬", "butik"],
    // 📱 Sociala medier
    ["Mariah dyker upp i ditt flöde på sociala medier 📱", "social"],
    ["En reel med Mariah väntar på dig. Scrolla försiktigt 📱", "social"],
    ["Någon lägger upp en story med låten idag 📱", "social"],
    ["TikTok har bestämt sig: idag är det Mariah-dag 📱", "social"],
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

  /** Dagens dom för en spelare: { text, place }. */
  window.mariahProphecy = (isoDate, player) => {
    const i = hash(`${isoDate}:${player}`) % PROPHECIES.length;
    // Se till att spelarna inte får samma dom samma dag
    const other = hash(`${isoDate}:${player === "p1" ? "p2" : "p1"}`) % PROPHECIES.length;
    const [text, place] = PROPHECIES[player === "p2" && i === other ? (i + 1) % PROPHECIES.length : i];
    return { text, place };
  };

  window.MARIAH_PROPHECY_PLACES = [...new Set(PROPHECIES.map(([, place]) => place))];
})();
