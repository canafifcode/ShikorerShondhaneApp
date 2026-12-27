import { messages } from "../core";

export const home = messages({
  en: {
    tagline:
      "Our family's roots and branches, our yearly picnics, and the memories we share.",
    exploreTree: "Explore the family tree",
    picnics: "Picnics & memories",
    next: {
      ongoing: "Happening now",
      upcoming: "Next picnic",
      ended: "Last picnic",
    },
    today: "Today",
    daysToGo: (n: number): string => (n === 1 ? "day to go" : "days to go"),
    seeDetails: "See details",
    seePhotos: "See the photos",
    waiting: {
      before:
        "Welcome! Your account is waiting for a family admin to approve it. You can check on it from",
      link: "your account",
      after: ".",
    },
    stats: {
      people: "people in the tree",
      branches: "branches",
      picnics: "picnics",
    },
    recent: "Recent memories",
    allPicnics: "All picnics →",
    noPhotos: "No photos yet. Share yours from a picnic's page.",
    join: {
      title: "Part of the family?",
      intro: "The family tree and our photos are private to family members.",
      steps: [
        ["Sign up", "Tell us your name, your parents and your close family."],
        [
          "Get approved",
          "A family admin checks who you are and places you in the tree.",
        ],
        [
          "Explore and share",
          "See the whole family tree and every picnic's photos, and add your own.",
        ],
      ] as [string, string][],
      cta: "Join the family site",
      logIn: "Log in",
    },
  },
  bn: {
    tagline:
      "আমাদের পরিবারের শেকড় ও শাখা-প্রশাখা, প্রতি বছরের পিকনিক, আর আমাদের সবার স্মৃতি।",
    exploreTree: "বংশবৃক্ষ দেখুন",
    picnics: "পিকনিক ও স্মৃতি",
    next: { ongoing: "এখন চলছে", upcoming: "পরের পিকনিক", ended: "গত পিকনিক" },
    today: "আজ",
    daysToGo: () => "দিন বাকি",
    seeDetails: "বিস্তারিত দেখুন",
    seePhotos: "ছবিগুলো দেখুন",
    waiting: {
      before:
        "স্বাগতম! আপনার অ্যাকাউন্টটি পরিবারের একজন অ্যাডমিনের অনুমোদনের অপেক্ষায় আছে। অবস্থা দেখতে পারবেন",
      link: "আপনার অ্যাকাউন্ট",
      after: " পাতা থেকে।",
    },
    stats: { people: "জন বংশবৃক্ষে", branches: "টি শাখা", picnics: "টি পিকনিক" },
    recent: "সাম্প্রতিক স্মৃতি",
    allPicnics: "সব পিকনিক →",
    noPhotos: "এখনও কোনো ছবি নেই। কোনো পিকনিকের পাতা থেকে আপনার ছবি শেয়ার করুন।",
    join: {
      title: "আপনি কি এই পরিবারের সদস্য?",
      intro: "বংশবৃক্ষ ও আমাদের ছবিগুলো শুধু পরিবারের সদস্যদের জন্য।",
      steps: [
        ["সাইন আপ করুন", "আপনার নাম, বাবা-মা ও নিকট পরিবারের কথা জানান।"],
        [
          "অনুমোদন নিন",
          "পরিবারের একজন অ্যাডমিন আপনার পরিচয় যাচাই করে আপনাকে বংশবৃক্ষে বসাবেন।",
        ],
        [
          "দেখুন ও শেয়ার করুন",
          "পুরো বংশবৃক্ষ আর প্রতিটি পিকনিকের ছবি দেখুন, নিজের ছবিও যোগ করুন।",
        ],
      ] as [string, string][],
      cta: "পরিবারের সাইটে যোগ দিন",
      logIn: "লগ ইন",
    },
  },
});
