import { db, sql } from "./client";
import {
  banners,
  cartItems,
  carts,
  categories,
  inventory,
  orderItems,
  orders,
  productReviews,
  products,
  serviceAreas,
  supportClaims,
} from "./schema";

type SeedProduct = {
  name: string;
  brand: string;
  unit: string;
  emoji: string;
  price: number;
  mrp: number;
  stock?: number;
  bestseller?: boolean;
  deal?: boolean;
};

const catalog: Record<
  string,
  { name: string; emoji: string; tint: string; children: Record<string, SeedProduct[]> }
> = {
  "fruits-veg": {
    name: "Fruits & Vegetables",
    emoji: "🥬",
    tint: "#dcefdc",
    children: {
      "fresh-fruits": [
        { name: "Robusta Banana", brand: "Farmcart", unit: "6 pcs", emoji: "🍌", price: 42, mrp: 52, bestseller: true },
        { name: "Shimla Apple", brand: "Farmcart", unit: "4 pcs", emoji: "🍎", price: 148, mrp: 180, deal: true },
        { name: "Nagpur Orange", brand: "Farmcart", unit: "1 kg", emoji: "🍊", price: 89, mrp: 110 },
        { name: "Pomegranate", brand: "Farmcart", unit: "2 pcs", emoji: "🍎", price: 126, mrp: 150 },
        { name: "Papaya", brand: "Farmcart", unit: "1 pc", emoji: "🥭", price: 58, mrp: 70 },
        { name: "Green Grapes", brand: "Farmcart", unit: "500 g", emoji: "🍇", price: 74, mrp: 90 },
      ],
      "fresh-veg": [
        { name: "Tomato Hybrid", brand: "Farmcart", unit: "500 g", emoji: "🍅", price: 28, mrp: 36, bestseller: true },
        { name: "Onion", brand: "Farmcart", unit: "1 kg", emoji: "🧅", price: 34, mrp: 42, bestseller: true },
        { name: "Potato", brand: "Farmcart", unit: "1 kg", emoji: "🥔", price: 32, mrp: 40 },
        { name: "Coriander", brand: "Farmcart", unit: "100 g", emoji: "🌿", price: 12, mrp: 16 },
        { name: "Spinach", brand: "Farmcart", unit: "250 g", emoji: "🥬", price: 22, mrp: 28 },
        { name: "Capsicum Green", brand: "Farmcart", unit: "250 g", emoji: "🫑", price: 36, mrp: 44, stock: 0 },
      ],
    },
  },
  dairy: {
    name: "Dairy, Bread & Eggs",
    emoji: "🥛",
    tint: "#e7eefc",
    children: {
      milk: [
        { name: "Toned Milk", brand: "Nandini", unit: "500 ml", emoji: "🥛", price: 27, mrp: 27, bestseller: true },
        { name: "Full Cream Milk", brand: "Amul", unit: "1 L", emoji: "🥛", price: 68, mrp: 68, bestseller: true },
        { name: "Cow Milk", brand: "Akshayakalpa", unit: "500 ml", emoji: "🐄", price: 42, mrp: 46 },
      ],
      bread: [
        { name: "Whole Wheat Bread", brand: "Modern", unit: "400 g", emoji: "🍞", price: 45, mrp: 50, bestseller: true },
        { name: "Milk Bread", brand: "Britannia", unit: "400 g", emoji: "🍞", price: 40, mrp: 45 },
        { name: "Brown Bread", brand: "Harvest Gold", unit: "400 g", emoji: "🥖", price: 48, mrp: 55 },
      ],
      eggs: [
        { name: "Farm Eggs", brand: "Eggoz", unit: "6 pcs", emoji: "🥚", price: 54, mrp: 66, bestseller: true },
        { name: "Brown Eggs", brand: "Henfruit", unit: "6 pcs", emoji: "🥚", price: 78, mrp: 90 },
        { name: "Country Eggs", brand: "Farmcart", unit: "6 pcs", emoji: "🥚", price: 84, mrp: 96, deal: true },
      ],
      butter: [
        { name: "Salted Butter", brand: "Amul", unit: "100 g", emoji: "🧈", price: 58, mrp: 60 },
        { name: "Cheese Slices", brand: "Amul", unit: "200 g", emoji: "🧀", price: 135, mrp: 145 },
        { name: "Fresh Paneer", brand: "Milky Mist", unit: "200 g", emoji: "🧀", price: 92, mrp: 105, bestseller: true },
        { name: "Curd", brand: "Nandini", unit: "400 g", emoji: "🥣", price: 32, mrp: 35 },
      ],
    },
  },
  staples: {
    name: "Atta, Rice & Dal",
    emoji: "🌾",
    tint: "#f3ead2",
    children: {
      atta: [
        { name: "Chakki Atta", brand: "Aashirvaad", unit: "5 kg", emoji: "🌾", price: 268, mrp: 310, bestseller: true },
        { name: "Multigrain Atta", brand: "Aashirvaad", unit: "5 kg", emoji: "🌾", price: 312, mrp: 349 },
        { name: "Besan", brand: "Fortune", unit: "500 g", emoji: "🟡", price: 62, mrp: 72 },
      ],
      rice: [
        { name: "Sona Masoori Rice", brand: "India Gate", unit: "5 kg", emoji: "🍚", price: 389, mrp: 450, deal: true },
        { name: "Basmati Rice", brand: "Daawat", unit: "1 kg", emoji: "🍚", price: 142, mrp: 165 },
        { name: "Poha Thick", brand: "Tata Sampann", unit: "500 g", emoji: "🥣", price: 48, mrp: 56 },
      ],
      dal: [
        { name: "Toor Dal", brand: "Tata Sampann", unit: "1 kg", emoji: "🫘", price: 168, mrp: 189, bestseller: true },
        { name: "Moong Dal", brand: "Tata Sampann", unit: "500 g", emoji: "🫘", price: 92, mrp: 108 },
        { name: "Chana Dal", brand: "24 Mantra", unit: "500 g", emoji: "🫘", price: 78, mrp: 90 },
        { name: "Rajma", brand: "Tata Sampann", unit: "500 g", emoji: "🫘", price: 86, mrp: 99 },
      ],
      oil: [
        { name: "Sunflower Oil", brand: "Fortune", unit: "1 L", emoji: "🫙", price: 148, mrp: 175, bestseller: true },
        { name: "Mustard Oil", brand: "Fortune", unit: "1 L", emoji: "🫙", price: 162, mrp: 185 },
        { name: "Ghee", brand: "Amul", unit: "500 ml", emoji: "🧈", price: 340, mrp: 365 },
      ],
    },
  },
  snacks: {
    name: "Snacks & Munchies",
    emoji: "🍿",
    tint: "#fde8d0",
    children: {
      chips: [
        { name: "Classic Salted Chips", brand: "Lay's", unit: "52 g", emoji: "🥔", price: 20, mrp: 20, bestseller: true },
        { name: "Magic Masala Chips", brand: "Lay's", unit: "52 g", emoji: "🥔", price: 20, mrp: 20 },
        { name: "Aloo Bhujia", brand: "Haldiram's", unit: "200 g", emoji: "🥨", price: 52, mrp: 60, bestseller: true },
        { name: "Moong Dal Namkeen", brand: "Haldiram's", unit: "200 g", emoji: "🥨", price: 55, mrp: 62 },
      ],
      biscuits: [
        { name: "Good Day Cashew", brand: "Britannia", unit: "200 g", emoji: "🍪", price: 40, mrp: 45 },
        { name: "Marie Gold", brand: "Britannia", unit: "250 g", emoji: "🍪", price: 35, mrp: 40, bestseller: true },
        { name: "Hide & Seek", brand: "Parle", unit: "120 g", emoji: "🍪", price: 30, mrp: 35 },
        { name: "Dark Fantasy", brand: "Sunfeast", unit: "75 g", emoji: "🍪", price: 40, mrp: 45, deal: true },
      ],
      chocolate: [
        { name: "Dairy Milk", brand: "Cadbury", unit: "50 g", emoji: "🍫", price: 40, mrp: 45 },
        { name: "KitKat", brand: "Nestle", unit: "37 g", emoji: "🍫", price: 30, mrp: 30 },
        { name: "5 Star", brand: "Cadbury", unit: "40 g", emoji: "🍫", price: 20, mrp: 20 },
      ],
    },
  },
  drinks: {
    name: "Cold Drinks & Juices",
    emoji: "🥤",
    tint: "#d9eef8",
    children: {
      soda: [
        { name: "Coca-Cola", brand: "Coca-Cola", unit: "750 ml", emoji: "🥤", price: 40, mrp: 40, bestseller: true },
        { name: "Thums Up", brand: "Coca-Cola", unit: "750 ml", emoji: "🥤", price: 40, mrp: 40 },
        { name: "Sprite", brand: "Coca-Cola", unit: "750 ml", emoji: "🥤", price: 40, mrp: 40 },
        { name: "Limca", brand: "Coca-Cola", unit: "750 ml", emoji: "🍋", price: 40, mrp: 40 },
      ],
      juice: [
        { name: "Mixed Fruit Juice", brand: "Real", unit: "1 L", emoji: "🧃", price: 110, mrp: 130, deal: true },
        { name: "Mango Juice", brand: "Maaza", unit: "1.2 L", emoji: "🥭", price: 75, mrp: 85, bestseller: true },
        { name: "Coconut Water", brand: "Paper Boat", unit: "200 ml", emoji: "🥥", price: 50, mrp: 55 },
      ],
      tea: [
        { name: "Red Label Tea", brand: "Brooke Bond", unit: "500 g", emoji: "🍵", price: 265, mrp: 290 },
        { name: "Green Tea", brand: "Lipton", unit: "25 bags", emoji: "🍵", price: 155, mrp: 175 },
        { name: "Instant Coffee", brand: "Nescafe", unit: "50 g", emoji: "☕", price: 175, mrp: 195 },
      ],
    },
  },
  instant: {
    name: "Instant Food",
    emoji: "🍜",
    tint: "#f8e1e1",
    children: {
      noodles: [
        { name: "Masala Noodles", brand: "Maggi", unit: "4 pack", emoji: "🍜", price: 56, mrp: 60, bestseller: true },
        { name: "Atta Noodles", brand: "Maggi", unit: "4 pack", emoji: "🍜", price: 72, mrp: 80 },
        { name: "Cup Noodles", brand: "Nissin", unit: "70 g", emoji: "🍜", price: 50, mrp: 55 },
      ],
      ready: [
        { name: "Tomato Soup", brand: "Knorr", unit: "53 g", emoji: "🍲", price: 55, mrp: 60 },
        { name: "Pasta Masala", brand: "Maggi", unit: "64 g", emoji: "🍝", price: 28, mrp: 32 },
        { name: "Ready Poha", brand: "MTR", unit: "180 g", emoji: "🥣", price: 45, mrp: 50 },
        { name: "Ready Upma", brand: "MTR", unit: "180 g", emoji: "🥣", price: 45, mrp: 50 },
      ],
      frozen: [
        { name: "French Fries", brand: "McCain", unit: "420 g", emoji: "🍟", price: 125, mrp: 145, deal: true },
        { name: "Veg Nuggets", brand: "McCain", unit: "325 g", emoji: "🧆", price: 155, mrp: 175 },
        { name: "Frozen Peas", brand: "Safal", unit: "500 g", emoji: "🟢", price: 78, mrp: 90 },
      ],
    },
  },
  care: {
    name: "Personal Care",
    emoji: "🧴",
    tint: "#efe4f6",
    children: {
      bath: [
        { name: "Bathing Soap", brand: "Dove", unit: "3x100 g", emoji: "🧼", price: 165, mrp: 189, bestseller: true },
        { name: "Body Wash", brand: "Nivea", unit: "250 ml", emoji: "🧴", price: 199, mrp: 249, deal: true },
        { name: "Shampoo", brand: "Clinic Plus", unit: "340 ml", emoji: "🧴", price: 198, mrp: 230 },
      ],
      oral: [
        { name: "Toothpaste", brand: "Colgate", unit: "150 g", emoji: "🪥", price: 92, mrp: 110, bestseller: true },
        { name: "Toothbrush", brand: "Oral-B", unit: "2 pcs", emoji: "🪥", price: 70, mrp: 80 },
        { name: "Mouthwash", brand: "Listerine", unit: "250 ml", emoji: "🧴", price: 145, mrp: 165 },
      ],
      hygiene: [
        { name: "Sanitary Pads", brand: "Whisper", unit: "15 pcs", emoji: "🩷", price: 168, mrp: 199 },
        { name: "Face Wash", brand: "Himalaya", unit: "100 ml", emoji: "🧴", price: 140, mrp: 160 },
        { name: "Handwash", brand: "Dettol", unit: "200 ml", emoji: "🧴", price: 99, mrp: 115 },
      ],
    },
  },
  home: {
    name: "Household",
    emoji: "🧹",
    tint: "#e4efe8",
    children: {
      clean: [
        { name: "Dishwash Gel", brand: "Vim", unit: "500 ml", emoji: "🍽️", price: 115, mrp: 135, bestseller: true },
        { name: "Floor Cleaner", brand: "Lizol", unit: "975 ml", emoji: "🧴", price: 189, mrp: 215 },
        { name: "Toilet Cleaner", brand: "Harpic", unit: "1 L", emoji: "🚽", price: 168, mrp: 199 },
        { name: "Detergent Powder", brand: "Surf Excel", unit: "1 kg", emoji: "🧺", price: 142, mrp: 165, deal: true },
      ],
      paper: [
        { name: "Kitchen Towels", brand: "Origami", unit: "2 rolls", emoji: "🧻", price: 99, mrp: 120 },
        { name: "Toilet Roll", brand: "Origami", unit: "4 rolls", emoji: "🧻", price: 145, mrp: 170 },
        { name: "Garbage Bags", brand: "Origami", unit: "30 pcs", emoji: "🗑️", price: 89, mrp: 110 },
      ],
      utility: [
        { name: "Aluminium Foil", brand: "Hindalco", unit: "9 m", emoji: "📦", price: 85, mrp: 99 },
        { name: "Matchbox", brand: "Homelites", unit: "10 pcs", emoji: "🔥", price: 20, mrp: 20 },
        { name: "AA Batteries", brand: "Duracell", unit: "4 pcs", emoji: "🔋", price: 160, mrp: 180 },
      ],
    },
  },
  "medicines-pharmacy": {
    name: "Medicines & Pharmacy",
    emoji: "💊",
    tint: "#fce8ec",
    children: {
      "pain-fever": [
        { name: "Paracetamol 500mg", brand: "Dolo", unit: "15 tabs", emoji: "💊", price: 32, mrp: 38, bestseller: true },
        { name: "ORS Hydration Pack", brand: "Electral", unit: "21.8 g", emoji: "🥤", price: 22, mrp: 25, bestseller: true },
        { name: "Pain Relief Gel", brand: "Volini", unit: "30 g", emoji: "🧴", price: 115, mrp: 135, deal: true },
        { name: "Digital Thermometer", brand: "Dr. Morepen", unit: "1 pc", emoji: "🌡️", price: 199, mrp: 249 },
      ],
      "first-aid-wellness": [
        { name: "Adhesive Bandages", brand: "Band-Aid", unit: "20 pcs", emoji: "🩹", price: 45, mrp: 55, bestseller: true },
        { name: "Antiseptic Liquid", brand: "Dettol", unit: "125 ml", emoji: "🧪", price: 68, mrp: 75 },
        { name: "Herbal Cough Syrup", brand: "Honitus", unit: "100 ml", emoji: "🍯", price: 98, mrp: 115 },
        { name: "Vitamin C Chewables", brand: "Limcee", unit: "15 tabs", emoji: "🍊", price: 30, mrp: 35 },
      ],
    },
  },
  "hot-food-meals": {
    name: "Hot Food & Meals",
    emoji: "🍱",
    tint: "#fff3e0",
    children: {
      "meals-bowls": [
        { name: "Veg Dum Biryani Bowl", brand: "OMINO Kitchen", unit: "400 g", emoji: "🍚", price: 179, mrp: 220, bestseller: true, deal: true },
        { name: "Paneer Butter Masala + Naan", brand: "OMINO Kitchen", unit: "1 combo", emoji: "🍛", price: 199, mrp: 249, bestseller: true },
        { name: "Masala Dosa Combo", brand: "South Express", unit: "2 pcs", emoji: "🥞", price: 119, mrp: 145 },
        { name: "Chicken Shawarma Wrap", brand: "Grill House", unit: "1 roll", emoji: "🌯", price: 149, mrp: 180 },
      ],
      "cafe-bakery": [
        { name: "Iced Cold Coffee", brand: "OMINO Cafe", unit: "250 ml", emoji: "☕", price: 89, mrp: 110, bestseller: true },
        { name: "Fudge Chocolate Brownie", brand: "OMINO Cafe", unit: "1 pc", emoji: "🍫", price: 79, mrp: 95 },
        { name: "Crispy Veg Puff", brand: "OMINO Cafe", unit: "2 pcs", emoji: "🥐", price: 54, mrp: 65 },
        { name: "Punjabi Samosa", brand: "OMINO Cafe", unit: "4 pcs", emoji: "🥟", price: 64, mrp: 80, deal: true },
      ],
    },
  },
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

async function seed() {
  await db.delete(productReviews);
  await db.delete(supportClaims);
  await db.delete(orderItems);
  await db.delete(orders);
  await db.delete(cartItems);
  await db.delete(carts);
  await db.delete(inventory);
  await db.delete(products);
  await db.delete(categories);
  await db.delete(banners);
  await db.delete(serviceAreas);

  await db.insert(serviceAreas).values([
    { pincode: "560001", city: "Bengaluru", storeName: "OMINO MG Road Hub", etaMinutes: 11 },
    { pincode: "560034", city: "Bengaluru", storeName: "OMINO Koramangala Hub", etaMinutes: 10 },
    { pincode: "560038", city: "Bengaluru", storeName: "OMINO Indiranagar Hub", etaMinutes: 12 },
    { pincode: "560095", city: "Bengaluru", storeName: "OMINO Koramangala 4th Hub", etaMinutes: 9 },
    { pincode: "560102", city: "Bengaluru", storeName: "OMINO HSR Layout Hub", etaMinutes: 10 },
  ]);

  await db.insert(banners).values([
    { title: "Medicines in 10 min", subtitle: "Pain relief, first-aid & wellness", tint: "#8c1d3d", emoji: "💊", sortOrder: 1 },
    { title: "Hot Food & Cafe", subtitle: "Biryani bowls, rolls & cold coffee", tint: "#9a4a0c", emoji: "🍱", sortOrder: 2 },
    { title: "Fresh Groceries", subtitle: "Fruits, dairy, snacks & staples", tint: "#1f4d3a", emoji: "🧺", sortOrder: 3 },
  ]);

  let parentOrder = 0;
  for (const [parentSlug, parent] of Object.entries(catalog)) {
    parentOrder += 1;
    const [parentRow] = await db
      .insert(categories)
      .values({
        slug: parentSlug,
        name: parent.name,
        emoji: parent.emoji,
        tint: parent.tint,
        sortOrder: parentOrder,
      })
      .returning();

    let childOrder = 0;
    for (const [childSlug, items] of Object.entries(parent.children)) {
      childOrder += 1;
      const [childRow] = await db
        .insert(categories)
        .values({
          slug: `${parentSlug}-${childSlug}`,
          name: childSlug
            .split("-")
            .map((part) => part[0].toUpperCase() + part.slice(1))
            .join(" "),
          emoji: parent.emoji,
          tint: parent.tint,
          parentId: parentRow.id,
          sortOrder: childOrder,
        })
        .returning();

      for (const item of items) {
        const [product] = await db
          .insert(products)
          .values({
            slug: slugify(`${item.brand}-${item.name}-${item.unit}`),
            name: item.name,
            brand: item.brand,
            unit: item.unit,
            description: `${item.brand} ${item.name}, packed for a ${item.unit} kitchen run. Kept cold or dry in the nearest OMINO crate.`,
            emoji: item.emoji,
            tint: parent.tint,
            pricePaise: item.price * 100,
            mrpPaise: item.mrp * 100,
            categoryId: childRow.id,
            isBestseller: Boolean(item.bestseller),
            isDeal: Boolean(item.deal),
          })
          .returning();

        await db.insert(inventory).values({
          productId: product.id,
          quantity: item.stock ?? 24,
        });
      }
    }
  }

  const count = await db.select().from(products);
  console.log(`Seeded ${count.length} products`);
}

seed()
  .then(async () => {
    await sql.end();
  })
  .catch(async (error) => {
    console.error(error);
    await sql.end();
    process.exit(1);
  });
