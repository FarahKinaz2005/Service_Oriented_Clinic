import { Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { Database } from './db.js';

@Injectable()
export class ProductsService implements OnApplicationBootstrap {
  constructor(private readonly database: Database) {}
  private get products() { return this.database.db.collection('products'); }

  async onApplicationBootstrap() {
    if (await this.products.countDocuments()) return;
    for (const [name, price] of [['Paracetamol 500mg', 35], ['Vitamin C', 90], ['Sunscreen SPF50', 320]] as const)
      await this.create({ name, price });
  }
  list() { return this.products.find({}, { projection: { _id: 0 } }).toArray(); }
  async one(id: number) {
    const p = await this.products.findOne({ id }, { projection: { _id: 0 } });
    if (!p) throw new NotFoundException('Product not found');
    return p;
  }
  async create(data: { name: string; price: number }) {
    const product = { id: await this.database.nextId('products'), name: data.name, price: data.price };
    await this.products.insertOne({ ...product });
    return product;
  }
}
