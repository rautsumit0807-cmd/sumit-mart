import { useEffect, useState } from "react";
import "./App.css";

const CART_STORAGE_KEY = "kisanMartCart";
const DEMO_INVENTORY_STORAGE_KEY = "kisanMartDemoInventory";
const WISHLIST_STORAGE_KEY = "kisanMartWishlist";
const PRODUCT_REVIEWS_STORAGE_KEY = "kisanMartProductReviews";
const ORDER_HISTORY_STORAGE_KEY = "kisanMartOrderHistory";
const FARMER_PROFILE_STORAGE_PREFIX = "kisanMartFarmerProfile:";
const MAX_REVIEW_LENGTH = 300;
const DEMO_DELIVERY_FEE = 40;
const DEMO_PAYMENT_METHOD = "Cash on Delivery (Demo)";
const ORDER_STATUS_FILTERS = [
  "All",
  "Placed",
  "Shipped",
  "Delivered",
  "Cancelled",
];
const ORDER_TRACKING_STAGES = [
  "Order Placed",
  "Order Confirmed",
  "Shipped",
  "Delivered",
];

function getCompletedOrderTrackingStage(status) {
  const normalizedStatus = typeof status === "string" ? status.toLowerCase() : "";

  if (normalizedStatus.includes("delivered")) {
    return 3;
  }
  if (
    normalizedStatus.includes("shipped") ||
    normalizedStatus.includes("out for delivery")
  ) {
    return 2;
  }
  if (
    normalizedStatus.includes("confirmed") ||
    normalizedStatus.includes("preparing")
  ) {
    return 1;
  }

  return 0;
}

function isOrderCancelled(status) {
  return typeof status === "string" && status.toLowerCase().includes("cancelled");
}

function getOrderStatusFilterCategory(status) {
  if (isOrderCancelled(status)) {
    return "Cancelled";
  }

  const completedStage = getCompletedOrderTrackingStage(status);
  if (completedStage === 3) {
    return "Delivered";
  }
  if (completedStage === 2) {
    return "Shipped";
  }

  return "Placed";
}

function getOrderSortTimestamp(order) {
  if (typeof order.createdAt === "string") {
    const savedTimestamp = Date.parse(order.createdAt);
    if (Number.isFinite(savedTimestamp)) {
      return savedTimestamp;
    }
  }

  if (typeof order.orderDate !== "string") {
    return null;
  }

  const legacyDateMatch = order.orderDate.match(
    /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/
  );
  if (!legacyDateMatch) {
    return null;
  }

  const monthIndex = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ].indexOf(legacyDateMatch[2].toLowerCase());
  if (monthIndex === -1) {
    return null;
  }

  const day = Number(legacyDateMatch[1]);
  const year = Number(legacyDateMatch[3]);
  const timestamp = Date.UTC(year, monthIndex, day);
  const parsedDate = new Date(timestamp);
  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== monthIndex ||
    parsedDate.getUTCDate() !== day
  ) {
    return null;
  }

  return timestamp;
}

function getOrderCostBreakdown(order) {
  const hasSavedBreakdown =
    Number.isFinite(order.productSubtotal) &&
    Number.isFinite(order.deliveryFee) &&
    Number.isFinite(order.totalAmount);

  if (!hasSavedBreakdown) {
    return {
      productSubtotal: order.totalAmount,
      deliveryFee: 0,
      totalAmount: order.totalAmount,
    };
  }

  return {
    productSubtotal: order.productSubtotal,
    deliveryFee: order.deliveryFee,
    totalAmount: order.totalAmount,
  };
}

function escapeCsvField(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function createEmptyFarmerProfile() {
  return {
    village: "",
    district: "",
    deliveryAddress: "",
    stateName: "",
    pinCode: "",
  };
}

function getFarmerProfileStorageKey(mobileNumber) {
  return `${FARMER_PROFILE_STORAGE_PREFIX}${encodeURIComponent(mobileNumber)}`;
}

function loadFarmerProfile(mobileNumber) {
  try {
    const savedProfile = localStorage.getItem(
      getFarmerProfileStorageKey(mobileNumber)
    );
    if (!savedProfile) {
      return null;
    }

    const parsedProfile = JSON.parse(savedProfile);
    if (
      !parsedProfile ||
      typeof parsedProfile !== "object" ||
      Array.isArray(parsedProfile)
    ) {
      throw new Error("Saved farmer profile must be an object.");
    }

    return {
      village: typeof parsedProfile.village === "string" ? parsedProfile.village : "",
      district: typeof parsedProfile.district === "string" ? parsedProfile.district : "",
      deliveryAddress:
        typeof parsedProfile.deliveryAddress === "string"
          ? parsedProfile.deliveryAddress
          : "",
      stateName: typeof parsedProfile.stateName === "string" ? parsedProfile.stateName : "",
      pinCode: typeof parsedProfile.pinCode === "string" ? parsedProfile.pinCode : "",
    };
  } catch (error) {
    console.error("Unable to load saved farmer profile.", error);
    return null;
  }
}

function loadOrderHistory() {
  try {
    const savedOrders = localStorage.getItem(ORDER_HISTORY_STORAGE_KEY);
    if (!savedOrders) {
      return [];
    }

    const parsedOrders = JSON.parse(savedOrders);
    if (!Array.isArray(parsedOrders)) {
      throw new Error("Saved order history must be an array.");
    }

    return parsedOrders;
  } catch (error) {
    console.error("Unable to load saved order history.", error);
    return [];
  }
}

function loadCart() {
  try {
    const savedCart = localStorage.getItem(CART_STORAGE_KEY);
    if (!savedCart) {
      return [];
    }

    const parsedCart = JSON.parse(savedCart);
    if (
      !Array.isArray(parsedCart) ||
      parsedCart.some(
        (item) =>
          !item ||
          typeof item !== "object" ||
          Array.isArray(item) ||
          typeof item.id !== "number" ||
          typeof item.name !== "string" ||
          typeof item.price !== "number" ||
          typeof item.icon !== "string"
      )
    ) {
      throw new Error("Saved cart must be an array of products.");
    }

    return parsedCart;
  } catch (error) {
    console.error("Unable to load saved cart.", error);
    return [];
  }
}

function loadDemoInventory(products) {
  const initialInventory = Object.fromEntries(
    products.map((product) => [product.id, product.stockQuantity])
  );

  try {
    const savedInventory = localStorage.getItem(DEMO_INVENTORY_STORAGE_KEY);
    if (!savedInventory) {
      return initialInventory;
    }

    const parsedInventory = JSON.parse(savedInventory);
    if (
      !parsedInventory ||
      typeof parsedInventory !== "object" ||
      Array.isArray(parsedInventory) ||
      products.some(
        (product) =>
          !Number.isInteger(parsedInventory[product.id]) ||
          parsedInventory[product.id] < 0
      )
    ) {
      throw new Error("Saved demo inventory must contain valid product quantities.");
    }

    return Object.fromEntries(
      products.map((product) => [product.id, parsedInventory[product.id]])
    );
  } catch (error) {
    console.error("Unable to load demo inventory.", error);
    return initialInventory;
  }
}

function loadWishlist() {
  try {
    const savedWishlist = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!savedWishlist) {
      return [];
    }

    const parsedWishlist = JSON.parse(savedWishlist);
    if (
      !Array.isArray(parsedWishlist) ||
      parsedWishlist.some((productId) => typeof productId !== "number")
    ) {
      throw new Error("Saved wishlist must be an array of product IDs.");
    }

    return parsedWishlist;
  } catch (error) {
    console.error("Unable to load saved wishlist.", error);
    return [];
  }
}

function loadProductReviews() {
  try {
    const savedReviews = localStorage.getItem(PRODUCT_REVIEWS_STORAGE_KEY);
    if (!savedReviews) {
      return [];
    }

    const parsedReviews = JSON.parse(savedReviews);
    if (
      !Array.isArray(parsedReviews) ||
      parsedReviews.some(
        (review) =>
          !review ||
          typeof review !== "object" ||
          Array.isArray(review) ||
          !Number.isInteger(review.productId) ||
          !Number.isInteger(review.rating) ||
          review.rating < 1 ||
          review.rating > 5 ||
          typeof review.text !== "string" ||
          !review.text.trim() ||
          review.text.length > MAX_REVIEW_LENGTH ||
          typeof review.author !== "string" ||
          typeof review.createdAt !== "string"
      )
    ) {
      throw new Error("Saved product reviews must contain valid review entries.");
    }

    return parsedReviews;
  } catch (error) {
    console.error("Unable to load saved product reviews.", error);
    return [];
  }
}

function App() {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sortOrder, setSortOrder] = useState("default");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [farmerReviews, setFarmerReviews] = useState(loadProductReviews);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [showFarmerAuth, setShowFarmerAuth] = useState(false);
  const [farmerAuthMode, setFarmerAuthMode] = useState("login");
  const [demoFarmerAccounts, setDemoFarmerAccounts] = useState([]);
  const [loggedInFarmer, setLoggedInFarmer] = useState(null);
  const [farmerNameInput, setFarmerNameInput] = useState("");
  const [farmerMobileInput, setFarmerMobileInput] = useState("");
  const [farmerPasswordInput, setFarmerPasswordInput] = useState("");
  const [farmerAuthError, setFarmerAuthError] = useState("");
  const [showFarmerProfile, setShowFarmerProfile] = useState(false);
  const [farmerProfile, setFarmerProfile] = useState(createEmptyFarmerProfile);
  const [farmerProfileSnapshot, setFarmerProfileSnapshot] = useState(
    createEmptyFarmerProfile
  );
  const [isEditingFarmerProfile, setIsEditingFarmerProfile] = useState(false);
  const [farmerProfileError, setFarmerProfileError] = useState("");
  const [farmerProfileMessage, setFarmerProfileMessage] = useState("");
  const [cart, setCart] = useState(loadCart);
  const [orderError, setOrderError] = useState("");
  const [wishlist, setWishlist] = useState(loadWishlist);
  const [reorderFeedback, setReorderFeedback] = useState(null);
  const [showCart, setShowCart] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [address, setAddress] = useState("");
  const [stateName, setStateName] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(DEMO_PAYMENT_METHOD);
  const [orderDetails, setOrderDetails] = useState(null);
  const [orderHistory, setOrderHistory] = useState(loadOrderHistory);
  const [showOrders, setShowOrders] = useState(false);
  const [showFarmerDashboard, setShowFarmerDashboard] = useState(false);
  const [orderStatusFilter, setOrderStatusFilter] = useState("All");
  const [orderSearchText, setOrderSearchText] = useState("");
  const [orderDateSort, setOrderDateSort] = useState("newest");

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (error) {
      console.error("Unable to save cart.", error);
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch (error) {
      console.error("Unable to save wishlist.", error);
    }
  }, [wishlist]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PRODUCT_REVIEWS_STORAGE_KEY,
        JSON.stringify(farmerReviews)
      );
    } catch (error) {
      console.error("Unable to save product reviews.", error);
    }
  }, [farmerReviews]);

  const products = [
    {
      id: 1,
      name: "Hybrid Wheat Seeds",
      price: 450,
      icon: "🌾",
      category: "Seeds",
      description:
        "Hybrid wheat seed for seasonal sowing. Follow the packet directions and local agricultural guidance.",
      inStock: true,
      stockQuantity: 50,
      availability: "Demo stock status; live local availability is not connected.",
      demoReviews: [
        {
          author: "Demo farmer",
          rating: 5,
          text: "The seed packet was easy to understand.",
        },
        {
          author: "Demo farmer",
          rating: 4,
          text: "A useful option for seasonal sowing.",
        },
      ],
    },
    {
      id: 2,
      name: "Organic Fertilizer",
      price: 650,
      icon: "🌱",
      category: "Fertilizers",
      description:
        "Organic fertilizer for supporting soil nutrition. Use according to the product label.",
      inStock: true,
      stockQuantity: 30,
      availability: "Demo stock status; live local availability is not connected.",
      demoReviews: [
        {
          author: "Demo farmer",
          rating: 5,
          text: "The product details and directions were clear.",
        },
      ],
    },
    {
      id: 3,
      name: "Crop Protection Spray",
      price: 380,
      icon: "🧴",
      category: "Crop Protection",
      description:
        "Crop protection spray. Identify the crop and pest, then follow all label directions.",
      inStock: false,
      stockQuantity: 0,
      availability: "Demo stock status; live local availability is not connected.",
      demoReviews: [
        {
          author: "Demo farmer",
          rating: 4,
          text: "Check the label and crop guidance before use.",
        },
      ],
    },
    {
      id: 4,
      name: "Drip Irrigation Kit",
      price: 1200,
      icon: "💧",
      category: "Irrigation",
      description:
        "Drip irrigation kit for targeted water delivery. Confirm layout and compatibility before installation.",
      inStock: true,
      stockQuantity: 15,
      availability: "Demo stock status; live local availability is not connected.",
      demoReviews: [
        {
          author: "Demo farmer",
          rating: 5,
          text: "A helpful kit for planning targeted watering.",
        },
      ],
    },
  ];
  const [demoInventory, setDemoInventory] = useState(() =>
    loadDemoInventory(products)
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        DEMO_INVENTORY_STORAGE_KEY,
        JSON.stringify(demoInventory)
      );
    } catch (error) {
      console.error("Unable to save demo inventory.", error);
    }
  }, [demoInventory]);

  const categories = ["All", ...new Set(products.map((product) => product.category))];
  const wishlistProducts = products.filter((product) =>
    wishlist.includes(product.id)
  );
  const selectedProductReviews = selectedProduct
    ? [
        ...farmerReviews.filter(
          (review) => review.productId === selectedProduct.id
        ),
        ...selectedProduct.demoReviews,
      ]
    : [];

  const toggleWishlist = (productId) => {
    setWishlist((currentWishlist) =>
      currentWishlist.includes(productId)
        ? currentWishlist.filter((savedProductId) => savedProductId !== productId)
        : [...currentWishlist, productId]
    );
  };

  const getItemCountInCart = (productId) => {
    return cart.filter((item) => item.id === productId).length;
  };
  const getAvailableAddQuantity = (
    product,
    quantityInCart = getItemCountInCart(product.id)
  ) => {
    if (!product.inStock) {
      return 0;
    }

    return Math.max(
      0,
      (demoInventory[product.id] ?? 0) - quantityInCart
    );
  };
  const addToCart = (product, requestedQuantity = 1) => {
    if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1) {
      return 0;
    }

    const quantityToAdd = Math.min(
      requestedQuantity,
      getAvailableAddQuantity(product)
    );
    if (quantityToAdd < 1) {
      return 0;
    }

    setCart((currentCart) => {
      const currentQuantity = currentCart.filter(
        (item) => item.id === product.id
      ).length;
      const currentAvailableQuantity = Math.max(
        0,
        (demoInventory[product.id] ?? 0) - currentQuantity
      );
      const actualQuantityToAdd = Math.min(
        quantityToAdd,
        currentAvailableQuantity
      );

      if (actualQuantityToAdd < 1) {
        return currentCart;
      }

      return [
        ...currentCart,
        ...Array.from({ length: actualQuantityToAdd }, () => product),
      ];
    });
    setOrderError("");
    return quantityToAdd;
  };
  const removeFromCart = (index) => {
    setCart(cart.filter((_, i) => i !== index));
    setOrderError("");
  };
  const removeOneProductById = (productId) => {
    const indexToRemove = cart.findIndex((item) => item.id === productId);
    if (indexToRemove !== -1) {
      removeFromCart(indexToRemove);
    }
  };
  const openProductDetails = (product) => {
    setReviewRating(0);
    setReviewText("");
    setReviewError("");
    setReviewMessage("");
    setSelectedProduct(product);
  };
  const submitProductReview = (event) => {
    event.preventDefault();
    const trimmedReview = reviewText.trim();

    if (
      !selectedProduct ||
      !Number.isInteger(reviewRating) ||
      reviewRating < 1 ||
      reviewRating > 5 ||
      !trimmedReview
    ) {
      setReviewError("Choose a star rating and write a review before submitting.");
      setReviewMessage("");
      return;
    }

    const newReview = {
      productId: selectedProduct.id,
      rating: reviewRating,
      text: trimmedReview,
      author: loggedInFarmer?.name || "Farmer",
      createdAt: new Date().toISOString(),
    };

    setFarmerReviews((currentReviews) => [newReview, ...currentReviews]);
    setReviewRating(0);
    setReviewText("");
    setReviewError("");
    setReviewMessage("Thanks! Your review has been added.");
  };
  const handlePlaceOrder = (e) => {
    e.preventDefault();

    const missingFields = [
      [customerName, "Customer Full Name"],
      [mobileNumber, "Mobile Number"],
      [address, "Full Delivery Address"],
      [stateName, "State"],
      [pinCode, "PIN Code"],
    ]
      .filter(([value]) => !value.trim())
      .map(([, label]) => label);

    if (missingFields.length > 0) {
      setOrderError(
        `Order not placed. Please complete these required fields: ${missingFields.join(", ")}.`
      );
      return;
    }

    const groupedItems = cart.reduce((acc, item) => {
      const existing = acc.find((entry) => entry.id === item.id);
      if (existing) {
        existing.quantity += 1;
        existing.subtotal += item.price;
      } else {
        acc.push({
          id: item.id,
          name: item.name,
          price: item.price,
          quantity: 1,
          subtotal: item.price,
        });
      }
      return acc;
    }, []);

    const inventoryErrors = groupedItems.flatMap((item) => {
      const product = products.find(
        (currentProduct) => currentProduct.id === item.id
      );
      if (!product || !product.inStock) {
        return [`${item.name} is not available in demo stock.`];
      }

      const availableQuantity = demoInventory[item.id] ?? 0;
      if (item.quantity > availableQuantity) {
        return [
          `${item.name}: ${availableQuantity} demo units remain, but ${item.quantity} are in your cart.`,
        ];
      }

      return [];
    });

    if (inventoryErrors.length > 0) {
      setOrderError(`Order not placed. ${inventoryErrors.join(" ")}`);
      return;
    }

    const updatedDemoInventory = { ...demoInventory };
    groupedItems.forEach((item) => {
      updatedDemoInventory[item.id] -= item.quantity;
    });
    setDemoInventory(updatedDemoInventory);
    setOrderError("");

    const productSubtotal = groupedItems.reduce(
      (sum, entry) => sum + entry.subtotal,
      0
    );
    const deliveryFee = DEMO_DELIVERY_FEE;
    const totalAmount = productSubtotal + deliveryFee;
    const demoOrderId = "KM-" + Math.floor(100000 + Math.random() * 900000);
    const orderCreatedAt = new Date();
    const orderDate = orderCreatedAt.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    const newOrder = {
      orderId: demoOrderId,
      items: groupedItems,
      productSubtotal,
      deliveryFee,
      totalAmount,
      orderDate,
      createdAt: orderCreatedAt.toISOString(),
      status: "Order Confirmed (Demo)",
      paymentMethod,
      customerName: customerName.trim(),
      mobileNumber: mobileNumber.trim(),
      address: address.trim(),
      stateName: stateName.trim(),
      pinCode: pinCode.trim(),
    };

    setOrderDetails(newOrder);
    const updatedOrderHistory = [...orderHistory, newOrder];
    setOrderHistory(updatedOrderHistory);
    try {
      localStorage.setItem(
        ORDER_HISTORY_STORAGE_KEY,
        JSON.stringify(updatedOrderHistory)
      );
    } catch (error) {
      console.error("Unable to save order history.", error);
    }
    setOrderPlaced(true);
    setShowCheckout(false);
    setCart([]);
  };

  const handleDownloadOrderHistory = () => {
    const csvHeaders = [
      "Order ID",
      "Order Date",
      "Status",
      "Items",
      "Product Subtotal",
      "Delivery Fee",
      "Total Amount",
      "Payment Method",
      "Customer Name",
      "Mobile Number",
      "Delivery Address",
    ];
    const csvRows = orderHistory.map((order) => {
      const costBreakdown = getOrderCostBreakdown(order);
      const items = Array.isArray(order.items)
        ? order.items
            .map((item) => {
              if (!item || typeof item !== "object") {
                return "";
              }

              const itemName = item.name ?? "";
              const quantity = item.quantity ?? "";
              const itemSubtotal =
                item.subtotal == null ? "" : ` (₹${item.subtotal})`;
              return `${itemName} × ${quantity}${itemSubtotal}`;
            })
            .filter(Boolean)
            .join("\n")
        : "";
      const deliveryAddress = [
        order.address,
        order.stateName,
        order.pinCode,
      ]
        .filter(Boolean)
        .join(", ");

      return [
        order.orderId,
        order.orderDate,
        order.status,
        items,
        costBreakdown.productSubtotal,
        costBreakdown.deliveryFee,
        costBreakdown.totalAmount,
        order.paymentMethod,
        order.customerName,
        order.mobileNumber,
        deliveryAddress,
      ];
    });
    const csvContent = [csvHeaders, ...csvRows]
      .map((row) => row.map(escapeCsvField).join(","))
      .join("\r\n");
    const csvBlob = new Blob(["\uFEFF", csvContent], {
      type: "text/csv;charset=utf-8",
    });
    const downloadUrl = URL.createObjectURL(csvBlob);
    const downloadLink = document.createElement("a");
    downloadLink.href = downloadUrl;
    downloadLink.download = `kisanmart-order-history-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  };

  const handleCancelOrder = (orderIndex) => {
    const order = orderHistory[orderIndex];
    if (!order) {
      return;
    }

    const completedStageIndex = getCompletedOrderTrackingStage(order.status);
    if (isOrderCancelled(order.status) || completedStageIndex >= 2) {
      return;
    }

    const confirmed = window.confirm(
      `Cancel demo order #${order.orderId}? This will not contact a store or process a refund.`
    );
    if (!confirmed) {
      return;
    }

    const updatedOrderHistory = orderHistory.map((currentOrder, index) =>
      index === orderIndex
        ? {
            ...currentOrder,
            status: "Cancelled (Demo)",
            cancelledFromStageIndex: completedStageIndex,
          }
        : currentOrder
    );

    setOrderHistory(updatedOrderHistory);
    try {
      localStorage.setItem(
        ORDER_HISTORY_STORAGE_KEY,
        JSON.stringify(updatedOrderHistory)
      );
    } catch (error) {
      console.error("Unable to save cancelled order status.", error);
    }
  };

  const handleReorder = (order, orderKey) => {
    let addedQuantity = 0;
    const outOfStockItems = [];
    const unavailableItems = [];
    const inventoryLimitedItems = [];

    order.items.forEach((item) => {
      const productName = item?.name || "Unnamed product";
      const quantity = item?.quantity;
      const product = products.find(
        (currentProduct) => currentProduct.id === item?.id
      );

      if (!Number.isInteger(quantity) || quantity < 1) {
        unavailableItems.push(`${productName} (saved quantity unavailable)`);
        return;
      }

      if (!product) {
        unavailableItems.push(`${productName} (no longer available)`);
        return;
      }

      if (!product.inStock) {
        outOfStockItems.push(`${productName} (×${quantity})`);
        return;
      }

      const quantityAdded = addToCart(product, quantity);
      addedQuantity += quantityAdded;
      if (quantityAdded < quantity) {
        inventoryLimitedItems.push(
          `${productName} (only ${quantityAdded} of ${quantity} requested units fit in demo inventory)`
        );
      }
    });

    const messages = [];
    if (addedQuantity > 0) {
      messages.push(
        `Added ${addedQuantity} ${addedQuantity === 1 ? "item" : "items"} to your cart.`
      );
    }
    if (outOfStockItems.length > 0) {
      messages.push(`Out of stock: ${outOfStockItems.join(", ")}.`);
    }
    if (unavailableItems.length > 0) {
      messages.push(`Could not reorder: ${unavailableItems.join(", ")}.`);
    }
    if (inventoryLimitedItems.length > 0) {
      messages.push(`Demo inventory limit reached: ${inventoryLimitedItems.join(", ")}.`);
    }
    if (messages.length === 0) {
      messages.push("No products from this order could be added to your cart.");
    }

    setReorderFeedback({ orderKey, message: messages.join(" ") });
  };

  const cartTotal = cart.reduce((total, item) => total + item.price, 0);
  const cartDeliveryFee = cart.length > 0 ? DEMO_DELIVERY_FEE : 0;
  const cartFinalTotal = cartTotal + cartDeliveryFee;
  const selectedProductInventory = selectedProduct
    ? demoInventory[selectedProduct.id] ?? 0
    : 0;
  const selectedProductCartQuantity = selectedProduct
    ? getItemCountInCart(selectedProduct.id)
    : 0;
  const selectedProductHasStock =
    Boolean(selectedProduct?.inStock) && selectedProductInventory > 0;
  const canAddSelectedProduct =
    selectedProductHasStock &&
    selectedProductCartQuantity < selectedProductInventory;

  const normalizedSearch = search.trim().toLowerCase();
  const filteredProducts = products.filter((product) => {
    const matchesSearch = [
      product.name,
      product.category,
      product.description,
    ].some((value) => value.toLowerCase().includes(normalizedSearch));
    const matchesCategory =
      selectedCategory === "All" || product.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });
  const sortedProducts = [...filteredProducts];

  const normalizedOrderSearch = orderSearchText.trim().toLowerCase();
  const filteredOrders = orderHistory
    .map((order, orderIndex) => ({ order, orderIndex }))
    .filter(({ order }) => {
      const matchesStatus =
        orderStatusFilter === "All" ||
        getOrderStatusFilterCategory(order.status) === orderStatusFilter;
      const matchesOrderId = String(order.orderId ?? "")
        .toLowerCase()
        .includes(normalizedOrderSearch);

      return matchesStatus && matchesOrderId;
    });
  const sortedOrders = [...filteredOrders].sort((entry, otherEntry) => {
    const entryTimestamp = getOrderSortTimestamp(entry.order);
    const otherTimestamp = getOrderSortTimestamp(otherEntry.order);

    if (entryTimestamp === null && otherTimestamp === null) {
      return entry.orderIndex - otherEntry.orderIndex;
    }
    if (entryTimestamp === null) {
      return 1;
    }
    if (otherTimestamp === null) {
      return -1;
    }
    if (entryTimestamp === otherTimestamp) {
      return entry.orderIndex - otherEntry.orderIndex;
    }

    return orderDateSort === "newest"
      ? otherTimestamp - entryTimestamp
      : entryTimestamp - otherTimestamp;
  });

  if (sortOrder === "price-low-to-high") {
    sortedProducts.sort((product, otherProduct) => product.price - otherProduct.price);
  } else if (sortOrder === "price-high-to-low") {
    sortedProducts.sort((product, otherProduct) => otherProduct.price - product.price);
  } else if (sortOrder === "name-a-to-z") {
    sortedProducts.sort((product, otherProduct) =>
      product.name.localeCompare(otherProduct.name)
    );
  }

  const renderProductCard = (product) => {
    const qtyInCart = getItemCountInCart(product.id);
    const inventoryQuantity = demoInventory[product.id] ?? 0;
    const hasStock = product.inStock && inventoryQuantity > 0;
    const canAddMore = getAvailableAddQuantity(product, qtyInCart) > 0;

    return (
      <div className="product-card" key={product.id}>
        <div className="product-image">
          <span className="product-category-tag">{product.category}</span>
          <button
            type="button"
            className={`wishlist-btn${
              wishlist.includes(product.id) ? " saved" : ""
            }`}
            aria-label={
              wishlist.includes(product.id)
                ? `Remove ${product.name} from wishlist`
                : `Add ${product.name} to wishlist`
            }
            aria-pressed={wishlist.includes(product.id)}
            onClick={() => toggleWishlist(product.id)}
          >
            {wishlist.includes(product.id) ? "♥" : "♡"}
          </button>
          <span aria-hidden="true">{product.icon}</span>
        </div>

        <div className="product-info">
          <h3>{product.name}</h3>

          <p className="product-description">{product.description}</p>
          <p
            className={`product-stock-status ${
              hasStock ? "in-stock" : "out-of-stock"
            }`}
            role="status"
          >
            <span aria-hidden="true">●</span>
            {hasStock ? "In Stock" : "Out of Stock"}
          </p>
          <p className="product-stock-quantity">
            Demo inventory remaining: {inventoryQuantity} (not live store stock)
          </p>
          <p className="store product-availability">{product.availability}</p>
          <button
            type="button"
            className="product-details-btn"
            aria-label={`View details for ${product.name}`}
            onClick={() => openProductDetails(product)}
          >
            View Details
          </button>
          <div className="price-row">
            <strong>₹{product.price}</strong>

            {qtyInCart > 0 ? (
              <div className="quantity-controls">
                <button
                  type="button"
                  className="quantity-btn"
                  aria-label={`Decrease ${product.name} quantity`}
                  onClick={() => removeOneProductById(product.id)}
                >
                  -
                </button>

                <span className="quantity-count">{qtyInCart} in cart</span>

                <button
                  type="button"
                  className="quantity-btn add-more-btn"
                  disabled={!canAddMore}
                  onClick={() => addToCart(product)}
                >
                  {!product.inStock || inventoryQuantity === 0
                    ? "Out of Stock"
                    : canAddMore
                      ? "Add More"
                      : "Stock Limit Reached"}
                </button>
              </div>
            ) : canAddMore ? (
              <button
                type="button"
                className="cart-btn"
                onClick={() => addToCart(product)}
              >
                Add to Cart
              </button>
            ) : (
              <button
                type="button"
                className="cart-btn out-of-stock-btn"
                disabled
              >
                Out of Stock
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const clearFarmerAuthFields = () => {
    setFarmerNameInput("");
    setFarmerMobileInput("");
    setFarmerPasswordInput("");
    setFarmerAuthError("");
  };

  const closeFarmerAuth = () => {
    setShowFarmerAuth(false);
    clearFarmerAuthFields();
  };

  const handleFarmerRegistration = (event) => {
    event.preventDefault();
    const name = farmerNameInput.trim();
    const mobileNumber = farmerMobileInput.trim();

    if (demoFarmerAccounts.some((account) => account.mobileNumber === mobileNumber)) {
      setFarmerAuthError("A demo account with this mobile number already exists.");
      return;
    }

    const newFarmerAccount = {
      name,
      mobileNumber,
      password: farmerPasswordInput,
    };

    setDemoFarmerAccounts((accounts) => [...accounts, newFarmerAccount]);
    setLoggedInFarmer({ name, mobileNumber });
    closeFarmerAuth();
  };

  const handleFarmerLogin = (event) => {
    event.preventDefault();
    const mobileNumber = farmerMobileInput.trim();
    const account = demoFarmerAccounts.find(
      (farmer) =>
        farmer.mobileNumber === mobileNumber &&
        farmer.password === farmerPasswordInput
    );

    if (!account) {
      setFarmerAuthError(
        "No matching demo account was found. Check your details or register first."
      );
      return;
    }

    setLoggedInFarmer({
      name: account.name,
      mobileNumber: account.mobileNumber,
    });
    closeFarmerAuth();
  };

  const handleFarmerLogout = () => {
    setLoggedInFarmer(null);
    setFarmerAuthMode("login");
    clearFarmerAuthFields();
  };

  const openFarmerProfile = () => {
    if (!loggedInFarmer) {
      setShowFarmerProfile(false);
      return;
    }

    const savedProfile =
      loadFarmerProfile(loggedInFarmer.mobileNumber) ||
      createEmptyFarmerProfile();
    setFarmerProfile(savedProfile);
    setFarmerProfileSnapshot(savedProfile);
    setIsEditingFarmerProfile(false);
    setFarmerProfileError("");
    setFarmerProfileMessage("");
    setShowFarmerProfile(true);
  };

  const handleFarmerProfileChange = (event) => {
    const { name, value } = event.target;
    setFarmerProfile((currentProfile) => ({
      ...currentProfile,
      [name]: value,
    }));
    setFarmerProfileMessage("");
  };

  const handleSaveFarmerProfile = (event) => {
    event.preventDefault();
    const profileToSave = {
      village: farmerProfile.village.trim(),
      district: farmerProfile.district.trim(),
      deliveryAddress: farmerProfile.deliveryAddress.trim(),
      stateName: farmerProfile.stateName.trim(),
      pinCode: farmerProfile.pinCode.trim(),
    };

    if (!/^\d{10}$/.test(loggedInFarmer.mobileNumber)) {
      setFarmerProfileError(
        "The saved mobile number must contain exactly 10 digits."
      );
      setFarmerProfileMessage("");
      return;
    }

    if (profileToSave.pinCode && !/^\d{6}$/.test(profileToSave.pinCode)) {
      setFarmerProfileError("PIN code must contain exactly 6 digits.");
      setFarmerProfileMessage("");
      return;
    }

    try {
      localStorage.setItem(
        getFarmerProfileStorageKey(loggedInFarmer.mobileNumber),
        JSON.stringify(profileToSave)
      );
      setFarmerProfile(profileToSave);
      setFarmerProfileSnapshot(profileToSave);
      setIsEditingFarmerProfile(false);
      setFarmerProfileError("");
      setFarmerProfileMessage("Profile saved on this device.");
    } catch (error) {
      console.error("Unable to save farmer profile.", error);
      setFarmerProfileError(
        "Your profile could not be saved. Check browser storage and try again."
      );
      setFarmerProfileMessage("");
    }
  };

  const handleStartEditingFarmerProfile = () => {
    setFarmerProfileSnapshot(farmerProfile);
    setIsEditingFarmerProfile(true);
    setFarmerProfileError("");
    setFarmerProfileMessage("");
  };

  const handleCancelEditingFarmerProfile = () => {
    setFarmerProfile(farmerProfileSnapshot);
    setIsEditingFarmerProfile(false);
    setFarmerProfileError("");
    setFarmerProfileMessage("");
  };

  const handleProceedToCheckout = () => {
    if (loggedInFarmer) {
      setCustomerName(loggedInFarmer.name);
      setMobileNumber(loggedInFarmer.mobileNumber);

      const savedProfile = loadFarmerProfile(loggedInFarmer.mobileNumber);
      if (savedProfile) {
        setFarmerProfile(savedProfile);
        setAddress(
          [savedProfile.deliveryAddress, savedProfile.village, savedProfile.district]
            .filter(Boolean)
            .join(", ")
        );
        setStateName(savedProfile.stateName);
        setPinCode(savedProfile.pinCode);
      }
    }

    setShowCart(false);
    setShowCheckout(true);
    setTimeout(() => {
      document.getElementById("checkout")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  };

  const farmerProfileCompletenessFields = [
    loggedInFarmer?.name,
    loggedInFarmer?.mobileNumber &&
      /^\d{10}$/.test(loggedInFarmer.mobileNumber)
      ? loggedInFarmer.mobileNumber
      : "",
    farmerProfile.village,
    farmerProfile.district,
    farmerProfile.deliveryAddress,
    farmerProfile.stateName,
    /^\d{6}$/.test(farmerProfile.pinCode) ? farmerProfile.pinCode : "",
  ];
  const farmerProfileCompletedFields = farmerProfileCompletenessFields.filter(
    (value) => typeof value === "string" && value.trim()
  ).length;
  const farmerProfileCompleteness = Math.round(
    (farmerProfileCompletedFields / farmerProfileCompletenessFields.length) * 100
  );

  const farmerOrderCounts = orderHistory.reduce(
    (counts, order) => {
      counts.total += 1;
      counts[getOrderStatusFilterCategory(order.status).toLowerCase()] += 1;
      return counts;
    },
    { total: 0, placed: 0, shipped: 0, delivered: 0, cancelled: 0 }
  );
  const recentFarmerOrders = [...orderHistory]
    .map((order, orderIndex) => ({ order, orderIndex }))
    .sort((entry, otherEntry) => {
      const entryTimestamp = getOrderSortTimestamp(entry.order);
      const otherTimestamp = getOrderSortTimestamp(otherEntry.order);
      if (entryTimestamp === null && otherTimestamp === null) {
        return otherEntry.orderIndex - entry.orderIndex;
      }
      if (entryTimestamp === null) return 1;
      if (otherTimestamp === null) return -1;
      return otherTimestamp - entryTimestamp;
    })
    .slice(0, 3)
    .map(({ order }) => order);

  return (
    <div className="app">
      <header className="navbar">
        <div className="logo">🌾 KisanMart</div>

        <nav>
          <a href="#home">Home</a>
          <a href="#products">Products</a>
          <a href="#wishlist">Wishlist</a>
          <a href="#stores">Krushi Kendra</a>

          <button
            className="cart-button"
            onClick={() => setShowCart(!showCart)}
          >
            🛒 Cart ({cart.length})
          </button>
          <button
            className="orders-button"
            onClick={() => setShowOrders(!showOrders)}
          >
            📦 My Orders
          </button>
          {loggedInFarmer ? (
            <div className="farmer-account-menu">
              <span className="farmer-welcome">
                🌾 {loggedInFarmer.name}
              </span>
              <button
                type="button"
                className="dashboard-button"
                onClick={() => setShowFarmerDashboard(true)}
              >
                Dashboard
              </button>
              <button
                type="button"
                className="profile-button"
                onClick={openFarmerProfile}
              >
                Profile
              </button>
              <button
                type="button"
                className="logout-btn"
                onClick={handleFarmerLogout}
              >
                Logout
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="login-btn"
              onClick={() => {
                clearFarmerAuthFields();
                setFarmerAuthMode("login");
                setShowFarmerAuth(true);
              }}
            >
              Farmer Login
            </button>
          )}
        </nav>
      </header>

      <main>
{showFarmerDashboard && loggedInFarmer && (
  <section className="farmer-dashboard-section" aria-labelledby="farmer-dashboard-title">
    <div className="farmer-dashboard">
      <div className="farmer-dashboard-header">
        <div>
          <span className="farmer-dashboard-eyebrow">Demo farmer dashboard</span>
          <h2 id="farmer-dashboard-title">Welcome, {loggedInFarmer.name}</h2>
          <p>Overview based on local demo data in this browser.</p>
        </div>
        <button
          type="button"
          className="farmer-dashboard-close"
          onClick={() => setShowFarmerDashboard(false)}
        >
          Close
        </button>
      </div>

      <div className="farmer-dashboard-summary">
        {[
          ["Total Orders", farmerOrderCounts.total, "📦", "orders"],
          ["Pending", farmerOrderCounts.placed, "⏳", "pending"],
          ["Shipped", farmerOrderCounts.shipped, "🚚", "shipped"],
          ["Delivered", farmerOrderCounts.delivered, "✓", "delivered"],
          ["Cancelled", farmerOrderCounts.cancelled, "×", "cancelled"],
          ["Wishlist", wishlist.length, "♡", "wishlist"],
          ["Cart", cart.length, "🛒", "cart"],
        ].map(([label, count, icon, tone]) => (
          <article className={`farmer-dashboard-stat farmer-dashboard-stat-${tone}`} key={label}>
            <span className="farmer-dashboard-stat-icon" aria-hidden="true">{icon}</span>
            <div>
              <span>{label}</span>
              <strong>{count}</strong>
            </div>
          </article>
        ))}
        <article className="farmer-dashboard-stat farmer-profile-stat">
          <span className="farmer-dashboard-stat-icon" aria-hidden="true">👤</span>
          <div className="farmer-profile-stat-content">
            <div className="farmer-profile-stat-label">
              <span>Profile completeness</span>
              <strong>{farmerProfileCompleteness}%</strong>
            </div>
            <div
              className="farmer-dashboard-profile-track"
              role="progressbar"
              aria-label="Profile completeness"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={farmerProfileCompleteness}
            >
              <span style={{ width: `${farmerProfileCompleteness}%` }} />
            </div>
          </div>
        </article>
      </div>

      <div className="farmer-dashboard-actions" aria-label="Farmer dashboard quick actions">
        <button
          type="button"
          onClick={() => {
            setShowFarmerDashboard(false);
            setShowOrders(true);
          }}
        >
            <span aria-hidden="true">📦</span>
            <span>My Orders</span>
        </button>
        <button type="button" onClick={openFarmerProfile}>
            <span aria-hidden="true">👤</span>
            <span>Profile</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setShowFarmerDashboard(false);
            setShowCart(true);
          }}
        >
          <span aria-hidden="true">🛒</span>
          <span>Cart</span>
        </button>
        <a href="#wishlist" onClick={() => setShowFarmerDashboard(false)}>
          <span aria-hidden="true">♡</span>
          <span>Wishlist</span>
        </a>
      </div>

      <section className="farmer-dashboard-recent" aria-labelledby="recent-orders-title">
        <div className="farmer-dashboard-recent-header">
          <div>
            <h3 id="recent-orders-title">Recent orders</h3>
            <p>Your latest marketplace activity</p>
          </div>
          {recentFarmerOrders.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setShowFarmerDashboard(false);
                setShowOrders(true);
              }}
            >
              View all
            </button>
          )}
        </div>
        {recentFarmerOrders.length === 0 ? (
          <p className="farmer-dashboard-empty">No demo orders have been placed yet.</p>
        ) : (
          <div className="farmer-dashboard-order-list">
            {recentFarmerOrders.map((order, index) => (
              <article
                className="farmer-dashboard-order"
                key={`${order.orderId || "order"}-${index}`}
              >
                <div>
                  <strong>Order #{order.orderId || "Unknown"}</strong>
                  <span>{order.orderDate || "Date unavailable"}</span>
                </div>
                <span className={`farmer-dashboard-order-status ${String(order.status || "").toLowerCase().replace(/\s+/g, "-")}`}>
                  {order.status || "Status unavailable"}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>

      <p className="farmer-dashboard-demo-note">
        Demo data only: account, order, cart and wishlist summaries are local frontend
        data and are not connected to a real backend.
      </p>
    </div>
  </section>
)}
{showOrders && (
  <section className="orders-section" aria-label="My orders">
    <div className="orders-card">
      <div className="orders-header">
        <div>
          <h2>📦 My Orders</h2>
          <p>Review your orders and delivery details.</p>
        </div>

        <div className="orders-header-actions">
          <button
            type="button"
            className="download-orders-btn"
            onClick={handleDownloadOrderHistory}
          >
            Download CSV
          </button>
          <button
            type="button"
            className="close-orders-btn"
            onClick={() => setShowOrders(false)}
          >
            Close
          </button>
        </div>
      </div>

      <label className="order-search-field" htmlFor="order-id-search">
        Search orders by Order ID
        <input
          id="order-id-search"
          type="search"
          value={orderSearchText}
          onChange={(event) => setOrderSearchText(event.target.value)}
          placeholder="Enter an Order ID"
        />
      </label>

      <label className="order-date-sort-field" htmlFor="order-date-sort">
        Sort orders by date
        <select
          id="order-date-sort"
          value={orderDateSort}
          onChange={(event) => setOrderDateSort(event.target.value)}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </label>

      <div className="order-status-filters" role="group" aria-label="Filter orders by status">
        {ORDER_STATUS_FILTERS.map((filter) => (
          <button
            key={filter}
            type="button"
            className={`order-status-filter${orderStatusFilter === filter ? " active" : ""}`}
            aria-pressed={orderStatusFilter === filter}
            onClick={() => setOrderStatusFilter(filter)}
          >
            {filter}
          </button>
        ))}
      </div>

      {orderHistory.length === 0 ? (
        <div className="orders-empty-state">
          <span aria-hidden="true">📦</span>
          <h3>No orders yet</h3>
          <p>Your placed orders will appear here.</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="orders-empty-state">
          <h3>No matching orders</h3>
          <p>Try a different Order ID or status filter.</p>
        </div>
      ) : (
        sortedOrders.map(({ order, orderIndex }) => {
          const orderKey = `${order.orderId || "order"}-${orderIndex}`;
          const costBreakdown = getOrderCostBreakdown(order);
          const isCancelled = isOrderCancelled(order.status);
          const cancellationStageIndex = Number.isInteger(
            order.cancelledFromStageIndex
          )
            ? Math.min(Math.max(order.cancelledFromStageIndex, 0), 1)
            : 1;
          const completedStageIndex = isCancelled
            ? cancellationStageIndex
            : getCompletedOrderTrackingStage(order.status);
          const canCancelOrder = !isCancelled && completedStageIndex < 2;

          return (
            <article
              key={orderKey}
              className="order-history-card"
            >
              <div className="order-history-header">
                <div>
                  <h3>Order #{order.orderId}</h3>
                  <p className="order-history-date">{order.orderDate}</p>
                </div>
                <span
                  className={`order-status-badge${isCancelled ? " cancelled" : ""}`}
                >
                  {order.status}
                </span>
              </div>

              <section
                className="order-tracking"
                aria-label={`Tracking for order ${order.orderId}`}
              >
                <div className="order-tracking-header">
                  <h4>Order tracking</h4>
                  <span>Demo</span>
                </div>

                <ol className="order-tracking-timeline">
                  {ORDER_TRACKING_STAGES.map((stage, stageIndex) => {
                    const isComplete = stageIndex <= completedStageIndex;
                    const isCurrent =
                      !isCancelled && stageIndex === completedStageIndex;

                    return (
                      <li
                        key={stage}
                        className={`order-tracking-step ${
                          isComplete ? "complete" : "pending"
                        }${isCurrent ? " current" : ""}`}
                        aria-current={isCurrent ? "step" : undefined}
                      >
                        <span
                          className="order-tracking-marker"
                          aria-hidden="true"
                        />
                        <div>
                          <strong>{stage}</strong>
                          {stageIndex === 0 && order.orderDate && (
                            <small>Placed on {order.orderDate}</small>
                          )}
                          {isCurrent && (
                            <small className="order-tracking-current">
                              Current demo status
                            </small>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>

                {isCancelled && (
                  <p className="order-cancelled-note" role="status">
                    This demo order was cancelled. Shipping and delivery were not started.
                    No store was contacted and no refund was processed.
                  </p>
                )}

                <p className="order-tracking-disclaimer">
                  Demo tracking only. Real store and delivery updates are not connected.
                </p>
              </section>

              <div className="order-customer-details">
                <p>
                  <strong>Customer:</strong> {order.customerName || "Not provided"}
                </p>
                <p>
                  <strong>Mobile:</strong> {order.mobileNumber || "Not provided"}
                </p>
                <p>
                  <strong>Delivery address:</strong>{" "}
                  {[order.address, order.stateName, order.pinCode]
                    .filter(Boolean)
                    .join(", ") || "Not provided"}
                </p>
                <p>
                  <strong>Payment:</strong> {order.paymentMethod || "Not provided"}
                </p>
              </div>

              <div className="order-history-items">
                <h4>Ordered products</h4>
                {Array.isArray(order.items) && order.items.length > 0 ? (
                  order.items.map((item, itemIndex) => (
                    <div
                      className="order-history-item"
                      key={`${item.id || item.name || "item"}-${itemIndex}`}
                    >
                      <span>
                        <strong>{item.name}</strong>
                        <small>Quantity: {item.quantity}</small>
                      </span>
                      <strong>₹{item.subtotal}</strong>
                    </div>
                  ))
                ) : (
                  <p>Product details unavailable.</p>
                )}
              </div>

              <div className="cost-breakdown">
                <div className="cost-breakdown-row">
                  <span>Product Subtotal</span>
                  <strong>₹{costBreakdown.productSubtotal}</strong>
                </div>
                <div className="cost-breakdown-row">
                  <span>
                    Demo Delivery Fee
                    <small>Demo fee; not an actual delivery quote</small>
                  </span>
                  <strong>₹{costBreakdown.deliveryFee}</strong>
                </div>
                <div className="order-history-total">
                  <span>Final Total</span>
                  <strong>₹{costBreakdown.totalAmount}</strong>
                </div>
              </div>

              {Array.isArray(order.items) && order.items.length > 0 && (
                <>
                  <button
                    type="button"
                    className="reorder-order-button"
                    onClick={() => handleReorder(order, orderKey)}
                  >
                    Reorder
                  </button>
                  {reorderFeedback?.orderKey === orderKey && (
                    <p className="reorder-feedback" role="status" aria-live="polite">
                      {reorderFeedback.message}
                    </p>
                  )}
                </>
              )}

              {canCancelOrder && (
                <button
                  type="button"
                  className="cancel-order-button"
                  onClick={() => handleCancelOrder(orderIndex)}
                >
                  Cancel Demo Order
                </button>
              )}
            </article>
          );
        })
      )}
    </div>
  </section>
)}
      <section id="home" className="hero">
          <div className="hero-content">
            <span className="badge">🌱 Farmer's Marketplace</span>

            <h1>
              Farm Products
              <br />
              <span>Near You</span>
            </h1>

            <p>
              Buy seeds, fertilizers, tools and crop protection products
              from your nearby Krushi Kendra.
            </p>

            <div className="search-box">
              <span>🔍</span>

              <input
                type="text"
                placeholder="Search seeds, fertilizer, tools..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <button>Search</button>
            </div>

            <div className="hero-buttons">
              <button className="primary-btn">
                Shop Products
              </button>

              <button className="secondary-btn">
                📍 Find Nearby Store
              </button>
            </div>
          </div>

          <div className="hero-card">
            <div className="farmer-icon">👨‍🌾</div>

            <h2>Smart Farming Starts Here</h2>

            <p>
              Quality products from trusted local sellers.
            </p>
          </div>
        </section>

        <section id="products" className="products-section">
          <div className="section-heading">
            <div>
              <span className="small-title">
                POPULAR PRODUCTS
              </span>

              <h2>Shop Farm Essentials</h2>
              <p className="products-intro">
                Browse by category or search by product name and farming need.
              </p>
            </div>
          </div>

          <div className="product-controls">
            <div className="category-filters" role="group" aria-label="Filter products by category">
              {categories.map((category) => (
                <button
                  type="button"
                  key={category}
                  className={`category-filter${selectedCategory === category ? " active" : ""}`}
                  aria-pressed={selectedCategory === category}
                  onClick={() => setSelectedCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>

            <label className="product-sort" htmlFor="product-sort">
              Sort by
              <select
                id="product-sort"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
              >
                <option value="default">Default / original order</option>
                <option value="price-low-to-high">Price: low to high</option>
                <option value="price-high-to-low">Price: high to low</option>
                <option value="name-a-to-z">Name: A–Z</option>
              </select>
            </label>
          </div>

          <p className="product-results-count" aria-live="polite">
            {filteredProducts.length}{" "}
            {filteredProducts.length === 1 ? "product" : "products"} found
          </p>

          <div className="product-grid">{sortedProducts.map(renderProductCard)}</div>

          {filteredProducts.length === 0 && (
            <p className="no-results">
              No products found.
            </p>
          )}
        </section>

        <section id="wishlist" className="products-section wishlist-section">
          <div className="section-heading">
            <div>
              <span className="small-title">SAVED FOR LATER</span>
              <h2>Your Wishlist</h2>
              <p className="products-intro">
                Your saved farm essentials are gathered here.
              </p>
            </div>
          </div>

          {wishlistProducts.length > 0 ? (
            <div className="product-grid">
              {wishlistProducts.map(renderProductCard)}
            </div>
          ) : (
            <div className="wishlist-empty-state">
              <span aria-hidden="true">♡</span>
              <h3>Your wishlist is empty</h3>
              <p>
                Save products with the heart button and they’ll be waiting for
                you here.
              </p>
              <a href="#products" className="wishlist-shop-link">
                Browse products
              </a>
            </div>
          )}
        </section>

        <section id="stores" className="store-section">
          <div>
            <span className="small-title">
              LOCAL SHOPPING
            </span>

            <h2>Find Your Nearby Krushi Kendra</h2>

            <p>
              Discover agricultural stores near your location
              and check available farm products.
            </p>

            <button className="primary-btn">
              📍 Find Stores Near Me
            </button>
          </div>

          <div className="map-card">
            <div className="map-pin">📍</div>

            <h3>Nearby Stores</h3>

            <p>Location services coming soon</p>
          </div>
        </section>
      </main>

      {showFarmerProfile && loggedInFarmer && (
        <div className="farmer-profile-backdrop">
          <section
            className="farmer-profile-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="farmer-profile-title"
          >
            <button
              type="button"
              className="farmer-profile-close"
              aria-label="Close farmer profile"
              onClick={() => {
                setShowFarmerProfile(false);
                setIsEditingFarmerProfile(false);
              }}
            >
              ×
            </button>

            <span className="farmer-auth-eyebrow">Farmer account</span>
            <h2 id="farmer-profile-title">My Profile</h2>

            <div className="farmer-profile-completeness">
              <div>
                <span>Profile completeness</span>
                <strong>{farmerProfileCompleteness}%</strong>
              </div>
              <div
                className="farmer-profile-completeness-track"
                role="progressbar"
                aria-label="Profile completeness"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={farmerProfileCompleteness}
              >
                <span style={{ width: `${farmerProfileCompleteness}%` }} />
              </div>
            </div>

            <form
              className="farmer-profile-form"
              onSubmit={handleSaveFarmerProfile}
            >
              <fieldset className="farmer-profile-section">
                <legend>Account Details</legend>
                <label>
                  Name
                  <input type="text" value={loggedInFarmer.name} readOnly />
                </label>
                <label>
                  Mobile number
                  <input
                    type="tel"
                    value={loggedInFarmer.mobileNumber}
                    readOnly
                    inputMode="numeric"
                  />
                </label>
              </fieldset>

              <fieldset className="farmer-profile-section">
                <legend>Delivery Details</legend>
                <label>
                  Village
                  <input
                    type="text"
                    name="village"
                    autoComplete="address-level3"
                    value={farmerProfile.village}
                    onChange={handleFarmerProfileChange}
                    disabled={!isEditingFarmerProfile}
                  />
                </label>

                <label>
                  District
                  <input
                    type="text"
                    name="district"
                    autoComplete="address-level2"
                    value={farmerProfile.district}
                    onChange={handleFarmerProfileChange}
                    disabled={!isEditingFarmerProfile}
                  />
                </label>

                <label>
                  Delivery address
                  <textarea
                    name="deliveryAddress"
                    rows="3"
                    autoComplete="street-address"
                    value={farmerProfile.deliveryAddress}
                    onChange={handleFarmerProfileChange}
                    disabled={!isEditingFarmerProfile}
                  />
                </label>

                <label>
                  State
                  <input
                    type="text"
                    name="stateName"
                    autoComplete="address-level1"
                    value={farmerProfile.stateName}
                    onChange={handleFarmerProfileChange}
                    disabled={!isEditingFarmerProfile}
                  />
                </label>

                <label>
                  PIN code
                  <input
                    type="text"
                    name="pinCode"
                    autoComplete="postal-code"
                    inputMode="numeric"
                    maxLength="6"
                    value={farmerProfile.pinCode}
                    onChange={handleFarmerProfileChange}
                    disabled={!isEditingFarmerProfile}
                  />
                </label>
              </fieldset>

              {farmerProfileError && (
                <p className="farmer-profile-error" role="alert">
                  {farmerProfileError}
                </p>
              )}
              {farmerProfileMessage && (
                <p className="farmer-profile-message" role="status">
                  {farmerProfileMessage}
                </p>
              )}

              {isEditingFarmerProfile ? (
                <div className="farmer-profile-actions">
                  <button type="submit" className="farmer-profile-save">
                    Save Changes
                  </button>
                  <button
                    type="button"
                    className="farmer-profile-cancel"
                    onClick={handleCancelEditingFarmerProfile}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="farmer-profile-edit"
                  onClick={handleStartEditingFarmerProfile}
                >
                  Edit Profile
                </button>
              )}
            </form>

            <p className="farmer-profile-note">
              Delivery details are saved in this browser for this mobile number.
              Passwords are not stored with your profile.
            </p>
          </section>
        </div>
      )}

      {showFarmerAuth && (
        <div className="farmer-auth-backdrop">
          <section
            className="farmer-auth-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="farmer-auth-title"
          >
            <button
              type="button"
              className="farmer-auth-close"
              aria-label="Close farmer login"
              onClick={closeFarmerAuth}
            >
              ×
            </button>

            <span className="farmer-auth-eyebrow">KisanMart account</span>
            <h2 id="farmer-auth-title">
              {farmerAuthMode === "register" ? "Farmer Registration" : "Farmer Login"}
            </h2>

            <div className="farmer-auth-tabs" role="group" aria-label="Choose login or registration">
              <button
                type="button"
                className={farmerAuthMode === "login" ? "active" : ""}
                aria-pressed={farmerAuthMode === "login"}
                onClick={() => {
                  setFarmerAuthMode("login");
                  setFarmerAuthError("");
                  setFarmerPasswordInput("");
                }}
              >
                Login
              </button>
              <button
                type="button"
                className={farmerAuthMode === "register" ? "active" : ""}
                aria-pressed={farmerAuthMode === "register"}
                onClick={() => {
                  setFarmerAuthMode("register");
                  setFarmerAuthError("");
                  setFarmerPasswordInput("");
                }}
              >
                Register
              </button>
            </div>

            <form
              className="farmer-auth-form"
              onSubmit={
                farmerAuthMode === "register"
                  ? handleFarmerRegistration
                  : handleFarmerLogin
              }
            >
              {farmerAuthMode === "register" && (
                <label>
                  Farmer name
                  <input
                    type="text"
                    autoComplete="name"
                    required
                    value={farmerNameInput}
                    onChange={(event) => setFarmerNameInput(event.target.value)}
                  />
                </label>
              )}

              <label>
                Mobile number
                <input
                  type="tel"
                  autoComplete="tel"
                  required
                  value={farmerMobileInput}
                  onChange={(event) => setFarmerMobileInput(event.target.value)}
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  autoComplete={
                    farmerAuthMode === "register" ? "new-password" : "current-password"
                  }
                  minLength={farmerAuthMode === "register" ? 6 : undefined}
                  required
                  value={farmerPasswordInput}
                  onChange={(event) => setFarmerPasswordInput(event.target.value)}
                />
              </label>

              {farmerAuthError && (
                <p className="farmer-auth-error" role="alert">
                  {farmerAuthError}
                </p>
              )}

              <button type="submit" className="farmer-auth-submit">
                {farmerAuthMode === "register" ? "Create Demo Account" : "Login"}
              </button>
            </form>

            <p className="farmer-auth-demo-note">
              Demo only: mobile numbers are not verified. Demo account details,
              including the password, stay in page memory and are cleared on refresh.
              Do not use a real password.
            </p>
          </section>
        </div>
      )}

      {selectedProduct && (
        <div className="product-details-backdrop">
          <section
            className="product-details-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-details-title"
          >
            <button
              type="button"
              className="product-details-close"
              aria-label="Close product details"
              onClick={() => setSelectedProduct(null)}
            >
              ×
            </button>

            <div className="product-details-icon" aria-hidden="true">
              {selectedProduct.icon}
            </div>
            <span className="product-category-tag">
              {selectedProduct.category}
            </span>
            <h2 id="product-details-title">{selectedProduct.name}</h2>
            <p className="product-details-description">
              {selectedProduct.description}
            </p>
            <p
              className={`product-stock-status ${
                selectedProductHasStock ? "in-stock" : "out-of-stock"
              }`}
              role="status"
            >
              <span aria-hidden="true">●</span>
              {selectedProductHasStock ? "In Stock" : "Out of Stock"}
            </p>
            <p className="product-stock-quantity">
              Demo inventory remaining: {selectedProductInventory} (not live store stock)
            </p>
            <p className="product-details-availability">
              {selectedProduct.availability}
            </p>
            <p className="product-details-price">
              ₹{selectedProduct.price}
            </p>

            {selectedProductCartQuantity > 0 ? (
              <div className="quantity-controls product-details-quantity">
                <button
                  type="button"
                  className="quantity-btn"
                  aria-label={`Decrease ${selectedProduct.name} quantity`}
                  onClick={() => removeOneProductById(selectedProduct.id)}
                >
                  -
                </button>
                <span className="quantity-count">
                  {selectedProductCartQuantity} in cart
                </span>
                <button
                  type="button"
                  className="quantity-btn add-more-btn"
                  disabled={!canAddSelectedProduct}
                  onClick={() => addToCart(selectedProduct)}
                >
                  {!selectedProduct.inStock || selectedProductInventory === 0
                    ? "Out of Stock"
                    : canAddSelectedProduct
                      ? "Add More"
                      : "Stock Limit Reached"}
                </button>
              </div>
            ) : canAddSelectedProduct ? (
              <button
                type="button"
                className="cart-btn product-details-add-btn"
                onClick={() => addToCart(selectedProduct)}
              >
                Add to Cart
              </button>
            ) : (
              <button
                type="button"
                className="cart-btn product-details-add-btn out-of-stock-btn"
                disabled
              >
                Out of Stock
              </button>
            )}

            <section className="product-reviews" aria-labelledby="product-reviews-title">
              <div className="product-reviews-header">
                <h3 id="product-reviews-title">
                  Ratings &amp; Reviews
                </h3>
                <span>{selectedProductReviews.length}</span>
              </div>

              {selectedProductReviews.length > 0 ? (
                <div className="product-review-list">
                  {selectedProductReviews.map((review, reviewIndex) => (
                    <article
                      className="product-review"
                      key={`${review.createdAt || "demo"}-${reviewIndex}`}
                    >
                      <div className="product-review-header">
                        <strong>{review.author}</strong>
                        <span
                          className="product-review-stars"
                          role="img"
                          aria-label={`${review.rating} out of 5 stars`}
                        >
                          {"★".repeat(review.rating)}
                          {"☆".repeat(5 - review.rating)}
                        </span>
                      </div>
                      <p>{review.text}</p>
                      {review.createdAt && (
                        <time dateTime={review.createdAt}>
                          {new Date(review.createdAt).toLocaleDateString("en-IN")}
                        </time>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="product-reviews-empty">
                  No reviews yet. Be the first to share your experience.
                </p>
              )}

              <form className="product-review-form" onSubmit={submitProductReview}>
                <h4>Write a review</h4>
                <fieldset className="product-review-rating">
                  <legend>Your rating</legend>
                  <div className="product-review-stars-input">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <label
                        className={`product-review-star${
                          reviewRating >= rating ? " selected" : ""
                        }`}
                        key={rating}
                      >
                        <input
                          type="radio"
                          name="product-review-rating"
                          value={rating}
                          aria-label={`${rating} ${
                            rating === 1 ? "star" : "stars"
                          }`}
                          required={rating === 1}
                          checked={reviewRating === rating}
                          onChange={() => {
                            setReviewRating(rating);
                            setReviewError("");
                            setReviewMessage("");
                          }}
                        />
                        <span aria-hidden="true">★</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <label htmlFor="product-review-text">Your review</label>
                <textarea
                  id="product-review-text"
                  rows="3"
                  maxLength={MAX_REVIEW_LENGTH}
                  required
                  value={reviewText}
                  onChange={(event) => {
                    setReviewText(event.target.value);
                    setReviewError("");
                    setReviewMessage("");
                  }}
                  placeholder="Share a short note about this product"
                />
                <span className="product-review-character-count">
                  {reviewText.length}/{MAX_REVIEW_LENGTH}
                </span>

                {reviewError && (
                  <p className="product-review-error" role="alert">
                    {reviewError}
                  </p>
                )}
                {reviewMessage && (
                  <p className="product-review-message" role="status">
                    {reviewMessage}
                  </p>
                )}

                <button type="submit" className="product-review-submit">
                  Submit review
                </button>
              </form>
            </section>
          </section>
        </div>
      )}

      {showCart && (
        <div className="cart-panel">
          <div className="cart-header">
            <h2>🛒 Your Cart</h2>

            <button onClick={() => setShowCart(false)}>
              ✕
            </button>
          </div>

          {cart.length === 0 ? (
            <p className="empty-cart">
              Your cart is empty.
            </p>
          ) : (
            <>
              <div className="cart-items">
                {cart.map((item, index) => (
                  <div className="cart-item" key={index}>
                    <span>
                      {item.icon} {item.name}
                    </span>

                    <strong>₹{item.price}</strong>

                    <button
                      onClick={() => removeFromCart(index)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <div className="cost-breakdown">
                <div className="cost-breakdown-row">
                  <span>Product Subtotal</span>
                  <strong>₹{cartTotal}</strong>
                </div>
                <div className="cost-breakdown-row">
                  <span>
                    Demo Delivery Fee
                    <small>Demo fee; not an actual delivery quote</small>
                  </span>
                  <strong>₹{cartDeliveryFee}</strong>
                </div>
                <div className="checkout-total-row">
                  <span>Final Total</span>
                  <strong>₹{cartFinalTotal}</strong>
                </div>
              </div>

              <button
                type="button"
                className="clear-cart-btn"
                onClick={() => {
                  if (window.confirm("Clear all items from your cart?")) {
                    setCart([]);
                  }
                }}
              >
                Clear Cart
              </button>

              <button
                className="checkout-btn"
                onClick={handleProceedToCheckout}
              >
                Proceed to Checkout
              </button>

              <button
                type="button"
                className="continue-shopping-btn"
                onClick={() => setShowCart(false)}
              >
                Continue Shopping
              </button>
            </>
          )}
        </div>
      )}
      {showCheckout && (
        <section className="checkout-section" id="checkout">
          <div className="checkout-card">
            <div className="checkout-header">
              <h2>Checkout</h2>
              <button
                type="button"
                className="close-checkout-btn"
                onClick={() => setShowCheckout(false)}
              >
                Close
              </button>
            </div>

            <div className="checkout-summary">
              <h3>Order Summary</h3>
              {cart.length === 0 ? (
                <p>Your cart is empty.</p>
              ) : (
                <>
                  {Object.values(
                    cart.reduce((acc, item) => {
                      if (!acc[item.id]) {
                        acc[item.id] = { ...item, quantity: 1 };
                      } else {
                        acc[item.id].quantity += 1;
                      }
                      return acc;
                    }, {})
                  ).map((item) => (
                    <div key={item.id} className="checkout-item-row">
                      <span>
                        {item.icon} {item.name} × {item.quantity}
                      </span>
                      <strong>₹{item.price * item.quantity}</strong>
                    </div>
                  ))}
                  <div className="cost-breakdown">
                    <div className="cost-breakdown-row">
                      <span>Product Subtotal</span>
                      <strong>₹{cartTotal}</strong>
                    </div>
                    <div className="cost-breakdown-row">
                      <span>
                        Demo Delivery Fee
                        <small>Demo fee; not an actual delivery quote</small>
                      </span>
                      <strong>₹{cartDeliveryFee}</strong>
                    </div>
                    <div className="checkout-total-row">
                      <span>Final Total</span>
                      <strong>₹{cartFinalTotal}</strong>
                    </div>
                  </div>
                  <div className="checkout-form">
                    <h3>Delivery Details</h3>

                    <input
                      type="text"
                      placeholder="Full Name"
                    />

                    <input
                      type="tel"
                      placeholder="Mobile Number"
                    />

                    <input
                      type="text"
                      placeholder="Village / City"
                    />

                    <input
                      type="text"
                      placeholder="Delivery Address"
                    />

                    <input
                      type="text"
                      placeholder="Pincode"
                    />

                    <button type="button" className="place-order-btn">
                      Place Order
                    </button>
                  </div>
                </>
              )}
            </div>

            <form
              onSubmit={handlePlaceOrder}
              className="checkout-form"
              noValidate
            >
              <h3>Delivery Details</h3>

              <label>
                Customer Full Name
                <input
                  type="text"
                  required
                  placeholder="Enter full name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </label>

              <label>
                Mobile Number
                <input
                  type="tel"
                  required
                  placeholder="10-digit mobile number"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                />
              </label>

              <label>
                Full Delivery Address
                <textarea
                  rows="3"
                  required
                  placeholder="Village/Town, Street, Landmark"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </label>

              <label>
                State
                <input
                  type="text"
                  required
                  placeholder="Enter state"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                />
              </label>

              <label>
                PIN Code
                <input
                  type="text"
                  required
                  placeholder="6-digit PIN code"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                />
              </label>

              <div className="payment-box">
                <label className="payment-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === DEMO_PAYMENT_METHOD}
                    onChange={() => setPaymentMethod(DEMO_PAYMENT_METHOD)}
                  />
                  <span>{DEMO_PAYMENT_METHOD}</span>
                </label>
                <p className="demo-note">
                  Demo only: No real order is sent to a store, and no real payment is processed or collected.
                </p>
              </div>

              {orderError && (
                <p className="inventory-order-error" role="alert">
                  {orderError}
                </p>
              )}

              <button
                type="submit"
                className="place-order-btn"
                disabled={cart.length === 0}
              >
                Place Order
              </button>
            </form>
          </div>
        </section>
      )}

      {orderPlaced && orderDetails && (
        <section className="order-success-section">
          <div className="order-success-card">
            <h2>Order Placed Successfully!</h2>
            <p className="demo-note">
              Demo only: No real order is sent to a store, and no real payment is processed or collected.
            </p>

            <div className="order-meta">
              <p>
                <strong>Order ID:</strong> {orderDetails.orderId}
              </p>
              <p>
                <strong>Order Date:</strong> {orderDetails.orderDate}
              </p>
              <p>
                <strong>Order Status:</strong> {orderDetails.status}
              </p>
              <p>
                <strong>Payment Method:</strong> {orderDetails.paymentMethod}
              </p>
              <p>
                <strong>Customer:</strong> {orderDetails.customerName} ({orderDetails.mobileNumber})
              </p>
              <p>
                <strong>Delivery Address:</strong> {orderDetails.address}, {orderDetails.stateName} -{" "}
                {orderDetails.pinCode}
              </p>
            </div>

            <div className="order-items-box">
              <h3>Ordered Products</h3>
              {orderDetails.items.map((item) => (
                <div key={item.id} className="checkout-item-row">
                  <span>
                    {item.name} × {item.quantity}
                  </span>
                  <strong>₹{item.subtotal}</strong>
                </div>
              ))}
              <div className="cost-breakdown">
                <div className="cost-breakdown-row">
                  <span>Product Subtotal</span>
                  <strong>₹{orderDetails.productSubtotal}</strong>
                </div>
                <div className="cost-breakdown-row">
                  <span>
                    Demo Delivery Fee
                    <small>Demo fee; not an actual delivery quote</small>
                  </span>
                  <strong>₹{orderDetails.deliveryFee}</strong>
                </div>
                <div className="checkout-total-row">
                  <span>Final Total</span>
                <strong>₹{orderDetails.totalAmount}</strong>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="continue-shopping-btn"
              onClick={() => {
                setOrderPlaced(false);
                setOrderDetails(null);
              }}
            >
              Continue Shopping
            </button>
          </div>
        </section>
      )}
      <footer>
        <div>
          <h2>🌾 KisanMart</h2>
          <p>Helping farmers buy better, locally.</p>
        </div>

        <p>© 2026 KisanMart. Made for farmers.</p>
      </footer>
    </div>
  );
}

export default App;
