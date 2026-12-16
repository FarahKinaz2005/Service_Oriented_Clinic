import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database.js';
import { CatalogClient } from './catalog.client.js';
import { CreateQuestionDto } from './dto/create-question.dto.js';
import { SubmitQuizDto } from './dto/submit-quiz.dto.js';
import { UpdateQuestionDto } from './dto/update-question.dto.js';
import { SPECIALTY_FOR, type Question, type QuizCategory, type QuizResult } from './quiz.types.js';

@Injectable()
export class QuizService {
  constructor(
    private readonly db: DatabaseService,
    private readonly catalog: CatalogClient,
  ) {}

  private get questionsCol() {
    return this.db.collection<Question>('questions');
  }

  private get results() {
    return this.db.collection<QuizResult>('results');
  }

  questions(includeInactive: boolean) {
    return this.questionsCol
      .find(includeInactive ? {} : { active: true }, { projection: { _id: 0 } })
      .sort({ order: 1, id: 1 })
      .toArray();
  }

  async question(id: number) {
    const q = await this.questionsCol.findOne({ id }, { projection: { _id: 0 } });
    if (!q) throw new NotFoundException(`Question ${id} not found`);
    return q;
  }

  async create(dto: CreateQuestionDto) {
    const id = await this.db.nextId('questions');
    const question: Question = {
      id,
      text: dto.text.trim(),
      order: dto.order ?? id,
      options: dto.options.map(o => ({ label: o.label.trim(), category: o.category, points: o.points })),
      active: dto.active ?? true,
      createdAt: new Date().toISOString(),
    };
    await this.questionsCol.insertOne({ ...question });
    return this.question(id);
  }

  async update(id: number, dto: UpdateQuestionDto) {
    await this.question(id);
    const changes = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    if (!Object.keys(changes).length) throw new BadRequestException('Nothing to update');
    await this.questionsCol.updateOne({ id }, { $set: changes });
    return this.question(id);
  }

  async remove(id: number) {
    await this.question(id);
    await this.questionsCol.deleteOne({ id });
    return { message: `Question ${id} deleted` };
  }

  // Scores the answers, finds the strongest category, then asks M1 what to recommend.
  async submit(dto: SubmitQuizDto) {
    const active = await this.questions(false);
    const byId = new Map(active.map(q => [q.id, q]));

    const scores: Record<string, number> = {};
    const answers: QuizResult['answers'] = [];
    for (const a of dto.answers) {
      const q = byId.get(a.questionId);
      if (!q) throw new BadRequestException(`Question ${a.questionId} does not exist or is not active`);
      const option = q.options[a.optionIndex];
      if (!option) throw new BadRequestException(`Question ${a.questionId} has no option ${a.optionIndex}`);
      scores[option.category] = (scores[option.category] ?? 0) + option.points;
      answers.push({ questionId: q.id, question: q.text, answer: option.label });
    }

    const topCategory = pickTop(scores);
    let recommendedServices: QuizResult['recommendedServices'] = [];
    let recommendedDoctors: QuizResult['recommendedDoctors'] = [];
    let catalogReachable = true;

    if (topCategory !== 'General') {
      const [services, doctors] = await Promise.all([
        this.catalog.servicesIn(topCategory),
        this.catalog.doctorsIn(SPECIALTY_FOR[topCategory] ?? topCategory),
      ]);
      catalogReachable = services !== null && doctors !== null;
      recommendedServices = services ?? [];
      recommendedDoctors = doctors ?? [];
    }

    const result: QuizResult = {
      id: randomUUID(),
      answers,
      scores,
      topCategory,
      recommendedServices,
      recommendedDoctors,
      catalogReachable,
      createdAt: new Date().toISOString(),
    };
    await this.results.insertOne({ ...result });
    return this.result(result.id);
  }

  async result(id: string) {
    const r = await this.results.findOne({ id }, { projection: { _id: 0 } });
    if (!r) throw new NotFoundException(`Result ${id} not found`);
    return r;
  }
}

// Highest score wins. "General" only wins if no specialty scored anything.
function pickTop(scores: Record<string, number>): QuizCategory {
  let best: QuizCategory = 'General';
  let bestScore = 0;
  for (const [category, score] of Object.entries(scores)) {
    if (category === 'General') continue;
    if (score > bestScore) { best = category as QuizCategory; bestScore = score; }
  }
  return best;
}
