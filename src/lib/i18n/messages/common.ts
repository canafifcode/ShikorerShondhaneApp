import { messages } from "../core";

export const common = messages({
  en: {
    siteName: "Shikorer Shondhane",
    nav: {
      events: "Events",
      tree: "Family tree",
      logIn: "Log in",
      join: "Join",
      myAccount: "My account",
      logOut: "Log out",
      menu: "Menu",
      about: "From the developer",
      admin: "Admin",
    },
    switchLanguage: "Show the site in Bangla",
    theme: { toDark: "Switch to dark mode", toLight: "Switch to light mode" },
    pleaseWait: "Please wait…",
    remove: "Remove",
    close: "Close",
    approval: {
      waiting:
        "Your account is waiting for a family admin to approve it. Once approved, you can see the family tree and upload photos and videos.",
      blocked:
        "This account has been blocked. Contact a family admin if you think this is a mistake.",
    },
    idle: {
      title: "Still there?",
      before:
        "To keep the family's information private, you'll be signed out in",
      after: "seconds.",
      stay: "Stay signed in",
      signOutNow: "Sign out now",
    },
    signedOut: {
      idle: (minutes: number) =>
        `You were signed out after ${minutes} minutes without activity, to keep the family's information private.`,
      expired: (days: number) =>
        `For your security, sessions end after ${days} days. Please log in again.`,
    },
    gender: { male: "Male", female: "Female" },
    photo: {
      choose: "Choose a photo",
      change: "Change photo",
      preparing: "Preparing the photo…",
      uploading: "Uploading your photo…",
      chooseImage: "Choose a photo (an image file).",
      tooBig: (mb: number) => `That photo is too large. Choose one under ${mb} MB.`,
      yours: "Your photo",
    },
  },
  bn: {
    siteName: "শেকড় সন্ধানে",
    nav: {
      events: "পিকনিক",
      tree: "বংশবৃক্ষ",
      logIn: "লগ ইন",
      join: "যোগ দিন",
      myAccount: "আমার অ্যাকাউন্ট",
      logOut: "লগ আউট",
      menu: "মেনু",
      about: "ডেভেলপারের কথা",
      admin: "অ্যাডমিন",
    },
    switchLanguage: "সাইটটি ইংরেজিতে দেখুন",
    theme: { toDark: "ডার্ক মোড চালু করুন", toLight: "লাইট মোড চালু করুন" },
    pleaseWait: "একটু অপেক্ষা করুন…",
    remove: "সরান",
    close: "বন্ধ করুন",
    approval: {
      waiting:
        "আপনার অ্যাকাউন্টটি পরিবারের একজন অ্যাডমিনের অনুমোদনের অপেক্ষায় আছে। অনুমোদন পেলে আপনি বংশবৃক্ষ দেখতে এবং ছবি ও ভিডিও আপলোড করতে পারবেন।",
      blocked:
        "এই অ্যাকাউন্টটি বন্ধ করে দেওয়া হয়েছে। ভুল মনে হলে পরিবারের একজন অ্যাডমিনের সাথে যোগাযোগ করুন।",
    },
    idle: {
      title: "এখনও আছেন?",
      before: "পরিবারের তথ্য গোপন রাখতে",
      after: "সেকেন্ডের মধ্যে আপনাকে সাইন আউট করা হবে।",
      stay: "সাইন ইন থাকুন",
      signOutNow: "এখনই সাইন আউট করুন",
    },
    signedOut: {
      idle: (minutes: number) =>
        `পরিবারের তথ্য গোপন রাখতে ${minutes.toLocaleString("bn-BD")} মিনিট কোনো কাজ না হওয়ায় আপনাকে সাইন আউট করা হয়েছে।`,
      expired: (days: number) =>
        `আপনার নিরাপত্তার জন্য ${days.toLocaleString("bn-BD")} দিন পর সেশন শেষ হয়ে যায়। অনুগ্রহ করে আবার লগ ইন করুন।`,
    },
    gender: { male: "পুরুষ", female: "মহিলা" },
    photo: {
      choose: "ছবি বেছে নিন",
      change: "ছবি বদলান",
      preparing: "ছবি প্রস্তুত হচ্ছে…",
      uploading: "আপনার ছবি আপলোড হচ্ছে…",
      chooseImage: "একটি ছবি (ইমেজ ফাইল) বেছে নিন।",
      tooBig: (mb: number) => `ছবিটি অনেক বড়। ${mb.toLocaleString("bn-BD")} MB-এর কম একটি ছবি বেছে নিন।`,
      yours: "আপনার ছবি",
    },
  },
});
