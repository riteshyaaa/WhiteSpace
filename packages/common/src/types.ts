import { z} from 'zod';


export const UserSchema =  z.object({
    name: z.string().min(3).max(50),
    email: z.email().trim().toLowerCase(),
    password: z.string().min(5).max(50)
})

export const LoginSchema = z.object({
    email: z.email().trim().toLowerCase(),
    password: z.string().min(5).max(50)
})

export const RoomSchema =  z.object({
    name: z.string().min(2).max(20),
   
})

export const RoomRoleSchema = z.enum(["OWNER", "EDITOR", "VIEWER"]);
export type RoomRole = z.infer<typeof RoomRoleSchema>;

export const EditableRoomRoleSchema = z.enum(["EDITOR", "VIEWER"]);
export const RoomInvitationSchema = z.object({
    email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
    role: EditableRoomRoleSchema.default("EDITOR"),
});

const CoordinateSchema = z.number().finite().min(-100_000).max(100_000);
const ShapeStyleSchema = z.object({
    stroke: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    fill: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
    strokeWidth: z.number().finite().min(0).max(64),
});
const ShapeBaseSchema = z.object({
    id: z.uuid(),
    version: z.number().int().positive().default(1),
    style: ShapeStyleSchema,
});

export const BoardShapeSchema = z.discriminatedUnion("type", [
    ShapeBaseSchema.extend({
        type: z.literal("rect"), variant: z.literal("database").optional(), x: CoordinateSchema, y: CoordinateSchema,
        width: z.number().finite().min(0).max(100_000), height: z.number().finite().min(0).max(100_000),
    }),
    ShapeBaseSchema.extend({
        type: z.literal("ellipse"), x: CoordinateSchema, y: CoordinateSchema,
        width: z.number().finite().min(0).max(100_000), height: z.number().finite().min(0).max(100_000),
    }),
    ShapeBaseSchema.extend({
        type: z.literal("diamond"), x: CoordinateSchema, y: CoordinateSchema,
        width: z.number().finite().min(0).max(100_000), height: z.number().finite().min(0).max(100_000),
    }),
    ShapeBaseSchema.extend({
        type: z.literal("line"),
        x1: CoordinateSchema, y1: CoordinateSchema, x2: CoordinateSchema, y2: CoordinateSchema,
    }),
    ShapeBaseSchema.extend({
        type: z.literal("arrow"),
        x1: CoordinateSchema, y1: CoordinateSchema, x2: CoordinateSchema, y2: CoordinateSchema,
    }),
    ShapeBaseSchema.extend({
        type: z.literal("freehand"),
        points: z.array(z.object({ x: CoordinateSchema, y: CoordinateSchema })).min(2).max(10_000),
    }),
    ShapeBaseSchema.extend({
        type: z.literal("text"), x: CoordinateSchema, y: CoordinateSchema,
        text: z.string().min(1).max(10_000), fontSize: z.number().finite().min(8).max(256),
    }),
]);
export type BoardShape = z.infer<typeof BoardShapeSchema>;

const RoomIdSchema = z.coerce.number().int().positive().safe();

export const ClientRealtimeMessageSchema = z.discriminatedUnion("type", [
    z.object({ type: z.literal("join_room"), roomId: RoomIdSchema }),
    z.object({ type: z.literal("leave_room"), roomId: RoomIdSchema }),
    z.object({ type: z.literal("shape_create"), roomId: RoomIdSchema, shape: BoardShapeSchema }),
    z.object({ type: z.literal("shape_update"), roomId: RoomIdSchema, shape: BoardShapeSchema }),
    z.object({
        type: z.literal("shape_delete"), roomId: RoomIdSchema, shapeId: z.uuid(),
        version: z.number().int().positive().default(1),
    }),
    z.object({ type: z.literal("cursor"), roomId: RoomIdSchema, x: CoordinateSchema, y: CoordinateSchema }),
    z.object({
        type: z.literal("chat"),
        roomId: RoomIdSchema,
        message: z.string().min(1).max(256_000),
    }),
]);

export type ClientRealtimeMessage = z.infer<typeof ClientRealtimeMessageSchema>;
