// NodeNext çözümlemesi "next/font/google" yolunu göremiyor; Next derleyicisi ise yalnız bu adı tanıyor.
declare module 'next/font/google' {
  export * from 'next/dist/compiled/@next/font/dist/google/index.js';
}
