import express from "express";
import bodyParser from "body-parser";
import methodOverride from "method-override";
import expressLayouts from "express-ejs-layouts";
import path from "path";
import { fileURLToPath } from "url";
import { db, initDb, all, get, run } from "./db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

initDb();

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(expressLayouts);
app.set("layout", "layout");

app.use(express.static(path.join(__dirname, "public")));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(methodOverride("_method"));

app.get("/", async (req, res) => {
  const stats = await all(`
    SELECT 
      (SELECT COUNT(*) FROM products) AS product_count,
      (SELECT COALESCE(SUM(quantity),0) FROM stock) AS total_stock,
      (SELECT COUNT(*) FROM purchases WHERE status='PAID') AS paid_count,
      (SELECT COUNT(*) FROM purchases WHERE status='CANCELED') AS canceled_count
  `);
  res.render("dashboard", { title: "Dashboard", stats: stats?.[0] });
});

app.get("/products", async (req, res) => {
  const products = await all(`
    SELECT p.*, s.quantity AS stock
    FROM products p LEFT JOIN stock s ON s.product_id = p.id
    ORDER BY p.id ASC
  `);
  res.render("products/index", { title: "Produk", products });
});

app.get("/purchases", async (req, res) => {
  const purchases = await all(`
    SELECT pu.*, p.name AS product_name
    FROM purchases pu
    JOIN products p ON p.id = pu.product_id
    ORDER BY pu.id DESC
  `);
  res.render("purchases/index", { title: "Pembelian", purchases });
});

app.get("/purchases/new", async (req, res) => {
  const products = await all(
    "SELECT p.id, p.name, p.price, s.quantity AS stock FROM products p JOIN stock s ON s.product_id = p.id ORDER BY p.name"
  );
  res.render("purchases/new", {
    title: "Input Pembelian",
    products,
    error: null,
    form: {},
  });
});

app.post("/purchases", async (req, res) => {
  const { product_id, quantity, buyer } = req.body;
  const qty = parseInt(quantity || "0", 10);
  try {
    const product = await get(
      "SELECT p.*, s.quantity AS stock FROM products p JOIN stock s ON s.product_id=p.id WHERE p.id=?",
      [product_id]
    );
    if (!product) throw new Error("Produk tidak ditemukan");
    if (qty <= 0) throw new Error("Qty harus > 0");
    if (product.stock < qty) throw new Error("Stok tidak cukup");

    await run("BEGIN TRANSACTION");
    const total = product.price * qty;
    const ins = await run(
      "INSERT INTO purchases(product_id, quantity, total_price, status, buyer) VALUES (?,?,?,?,?)",
      [product.id, qty, total, "PAID", buyer || null]
    );
    await run("UPDATE stock SET quantity = quantity - ? WHERE product_id = ?", [
      qty,
      product.id,
    ]);
    await run("COMMIT");

    res.redirect("/purchases");
  } catch (e) {
    await run("ROLLBACK").catch(() => {});
    const products = await all(
      "SELECT p.id, p.name, p.price, s.quantity AS stock FROM products p JOIN stock s ON s.product_id=p.id ORDER BY p.name"
    );
    res
      .status(400)
      .render("purchases/new", {
        title: "Input Pembelian",
        products,
        error: e.message,
        form: { product_id, quantity: qty, buyer },
      });
  }
});

app.post("/purchases/:id/cancel", async (req, res) => {
  const id = req.params.id;
  try {
    const purchase = await get("SELECT * FROM purchases WHERE id=?", [id]);
    if (!purchase) throw new Error("Data pembelian tidak ditemukan");
    if (purchase.status === "CANCELED")
      throw new Error("Pembelian sudah dibatalkan");

    await run("BEGIN TRANSACTION");
    await run('UPDATE purchases SET status = "CANCELED" WHERE id=?', [id]);
    await run("UPDATE stock SET quantity = quantity + ? WHERE product_id=?", [
      purchase.quantity,
      purchase.product_id,
    ]);
    await run("COMMIT");

    res.redirect("/purchases");
  } catch (e) {
    await run("ROLLBACK").catch(() => {});
    res.status(400).send(e.message);
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
