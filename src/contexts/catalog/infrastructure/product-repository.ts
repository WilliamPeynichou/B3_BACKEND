import { DataTypes, Model, Op, type CreationOptional, type InferAttributes, type InferCreationAttributes, type OrderItem, type Sequelize, type WhereOptions } from 'sequelize';
import type { Page } from '../../../core/domain/page';
import { escapeLike } from '../../../core/infrastructure/database';
import type { ListProductsQuery, NewProduct, Product, ProductChanges, ProductSort } from '../domain/entities';
import type { ProductRepository } from '../application/ports';

export class ProductModel extends Model<InferAttributes<ProductModel>, InferCreationAttributes<ProductModel>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare price: number;
  declare img: string | null;
  declare ownerId: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initCatalogModels(sequelize: Sequelize): void {
  ProductModel.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING, allowNull: false },
      price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
      img: { type: DataTypes.STRING, allowNull: true },
      ownerId: { type: DataTypes.INTEGER, allowNull: true, field: 'user_id' },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'Product', tableName: 'product', underscored: true, timestamps: true },
  );
}

const toProduct = (row: ProductModel): Product => ({
  id: row.id,
  name: row.name,
  price: Number(row.price),
  img: row.img,
  ownerId: row.ownerId,
  createdAt: row.createdAt,
});

const ORDERS: Record<ProductSort, OrderItem[]> = {
  newest: [['createdAt', 'DESC'], ['id', 'DESC']],
  oldest: [['createdAt', 'ASC'], ['id', 'ASC']],
  price_asc: [['price', 'ASC'], ['id', 'ASC']],
  price_desc: [['price', 'DESC'], ['id', 'ASC']],
  name: [['name', 'ASC'], ['id', 'ASC']],
};

export class SequelizeProductRepository implements ProductRepository {
  async create(product: NewProduct): Promise<Product> {
    return toProduct(await ProductModel.create(product));
  }

  async findById(id: number): Promise<Product | null> {
    const row = await ProductModel.findByPk(id);
    return row && toProduct(row);
  }

  async update(id: number, changes: ProductChanges): Promise<Product | null> {
    const row = await ProductModel.findByPk(id);
    if (!row) return null;
    await row.update(changes);
    return toProduct(row);
  }

  async delete(id: number): Promise<boolean> {
    return (await ProductModel.destroy({ where: { id } })) === 1;
  }

  async list({ page, limit, search, minPrice, maxPrice, sort }: ListProductsQuery): Promise<Page<Product>> {
    const price = {
      ...(minPrice !== undefined ? { [Op.gte]: minPrice } : {}),
      ...(maxPrice !== undefined ? { [Op.lte]: maxPrice } : {}),
    };
    const where: WhereOptions = {
      ...(search ? { name: { [Op.like]: `%${escapeLike(search)}%` } } : {}),
      ...(minPrice !== undefined || maxPrice !== undefined ? { price } : {}),
    };
    const { rows, count } = await ProductModel.findAndCountAll({ where, order: ORDERS[sort], limit, offset: (page - 1) * limit });
    return { items: rows.map(toProduct), total: count };
  }
}
