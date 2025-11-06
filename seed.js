import { db, initDb, run } from "./db.js";

initDb();

const products = [
  { name: "Kopi Arabica 250g", price: 85000, qty: 20 },
  { name: "Kopi Robusta 250g", price: 65000, qty: 25 },
  { name: "Teh Hijau Premium", price: 42000, qty: 30 },
  { name: "Gula Organik 1kg", price: 55000, qty: 15 },
  { name: "Susu Almond 1L", price: 38000, qty: 18 },
  { name: "Madu Hutan 250ml", price: 95000, qty: 12 },
  { name: "Cokelat Bubuk 200g", price: 33000, qty: 22 },
  { name: "Biskuit Gandum", price: 25000, qty: 40 },
  { name: "Granola 400g", price: 72000, qty: 10 },
  { name: "Matcha Latte 200g", price: 88000, qty: 8 },
  
];

async function seed() {
  try {
    await run("DELETE FROM purchases");
    await run("DELETE FROM stock");
    await run("DELETE FROM products");

    for (const p of products) {
      const { lastID } = await run(
        "INSERT INTO products(name, price) VALUES (?,?)",
        [p.name, p.price]
      );
      await run("INSERT INTO stock(product_id, quantity) VALUES (?,?)", [
        lastID,
        p.qty,
      ]);
    }

    console.log("Seeding selesai.");
    db.close();
  } catch (e) {
    console.error(e);
    db.close();
  }
}

seed();
