import { Product } from '../../types';

/**
 * What a brand-new product is, before anybody types into it.
 *
 * This twenty-two-field object was written out twice — once in
 * `useProductForm`, once in the Inventory page's "add product" handler — and
 * the SKU generator with it. Two copies of a default shape is the quiet kind
 * of duplication: nothing breaks when they drift, a product created from one
 * route simply carries a field the other route's products do not, and the
 * first anyone hears of it is a report that comes out wrong.
 */

/**
 * A fresh SKU: the store's prefix and five digits.
 *
 * Random rather than sequential because the client cannot know what the shop
 * already has; the field is editable, and the server is what enforces
 * uniqueness.
 */
export const newProductSku = (skuPrefix = ''): string =>
    `${skuPrefix}${Math.floor(10000 + Math.random() * 90000)}`;

/** The blank product every "add product" route starts from. */
export const blankProduct = (skuPrefix = ''): Omit<Product, 'id'> => ({
    name: '',
    description: '',
    sku: newProductSku(skuPrefix),
    categoryId: undefined,
    price: 0,
    stock: 0,
    imageUrls: [],
    status: 'active',
    barcode: '',
    costPrice: 0,
    supplierId: undefined,
    brand: '',
    reorderPoint: 0,
    safetyStock: 0,
    weight: 0,
    dimensions: '',
    variants: [],
    customAttributes: {},
    unitOfMeasure: 'unit',
});
