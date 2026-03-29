const express = require("express");
const Order = require("../models/Order");
const MenuItem = require("../models/MenuItem");
const Student = require("../models/Student");

const router = express.Router();

// Helper function
async function calculateTotalPrice(items) {
  if (!items || items.length === 0)
    throw new Error("Items array cannot be empty");

  const menuItemIds = items.map((item) => item.menuItem);
  const menuItems = await MenuItem.find({ _id: { $in: menuItemIds } });

  const priceMap = {};
  menuItems.forEach((item) => {
    priceMap[item._id.toString()] = item.price;
  });

  let total = 0;
  for (const item of items) {
    const price = priceMap[item.menuItem];
    if (!price) throw new Error(`Menu item not found: ${item.menuItem}`);
    total += price * item.quantity;
  }
  return total;
}

// POST /orders - Place order
router.post("/", async (req, res) => {
  try {
    const { student, items } = req.body;

    if (!student) throw new Error("Student ID is required");
    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new Error("Items must be a non-empty array");
    }

    // Check student exists
    const studentExists = await Student.findById(student);
    if (!studentExists) throw new Error("Student not found");

    const totalPrice = await calculateTotalPrice(items);

    const order = new Order({
      student,
      items,
      totalPrice,
      status: "PLACED",
    });

    const savedOrder = await order.save();
    const populatedOrder = await Order.findById(savedOrder._id)
      .populate("student")
      .populate("items.menuItem");

    res.status(201).json(populatedOrder);
  } catch (err) {
    console.error("Error creating order:", err.message);
    res.status(400).json({ error: err.message });
  }
});

// GET /orders (with pagination)
router.get("/", async (req, res) => {
  try {
    let { page = 1, limit = 10 } = req.query;
    page = parseInt(page);
    limit = parseInt(limit);
    const skip = (page - 1) * limit;

    const orders = await Order.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("student")
      .populate("items.menuItem");

    const total = await Order.countDocuments();

    res.json({
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      orders,
    });
  } catch (err) {
    console.error("Error fetching orders:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /orders/:id
router.get("/:id", async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate("student")
      .populate("items.menuItem");
    if (!order) return res.status(404).json({ error: "Order not found" });
    res.json(order);
  } catch (err) {
    console.error("Error fetching order:", err.message);
    res.status(400).json({ error: "Invalid order ID" });
  }
});

// PATCH /orders/:id/status
router.patch("/:id/status", async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = ["PLACED", "PREPARING", "DELIVERED", "CANCELLED"];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const updatedOrder = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true },
    )
      .populate("student")
      .populate("items.menuItem");

    if (!updatedOrder)
      return res.status(404).json({ error: "Order not found" });

    res.json(updatedOrder);
  } catch (err) {
    console.error("Error updating order status:", err.message);
    res.status(400).json({ error: err.message });
  }
});

// DELETE /orders/:id
router.delete("/:id", async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ error: "Order not found" });
    res.json({ message: "Order deleted successfully" });
  } catch (err) {
    console.error("Error deleting order:", err.message);
    res.status(400).json({ error: "Invalid order ID" });
  }
});

module.exports = router;
