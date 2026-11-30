import { z } from "@avuny/zod";
export declare const CreateWarehouseLocationSchema: z.ZodObject<{
    width: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    height: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    depth: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    maxWeight: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    maxVolume: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    code: z.ZodString;
    name: z.ZodOptional<z.ZodString>;
    type: z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>;
    purpose: z.ZodOptional<z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>>;
    isStockable: z.ZodOptional<z.ZodBoolean>;
    isPickable: z.ZodOptional<z.ZodBoolean>;
    isReceivable: z.ZodOptional<z.ZodBoolean>;
    barcode: z.ZodOptional<z.ZodString>;
    sortOrder: z.ZodDefault<z.ZodNumber>;
}, z.core.$strip>;
export type CreateWarehouseLocationInput = z.infer<typeof CreateWarehouseLocationSchema>;
export declare const UpdateWarehouseLocationSchema: z.ZodObject<{
    width: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    height: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    depth: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    maxWeight: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    maxVolume: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    code: z.ZodOptional<z.ZodString>;
    name: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>>;
    purpose: z.ZodOptional<z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>>;
    applyToDescendants: z.ZodOptional<z.ZodBoolean>;
    isStockable: z.ZodOptional<z.ZodBoolean>;
    isPickable: z.ZodOptional<z.ZodBoolean>;
    isReceivable: z.ZodOptional<z.ZodBoolean>;
    sortOrder: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export type UpdateWarehouseLocationInput = z.infer<typeof UpdateWarehouseLocationSchema>;
export declare const MoveWarehouseLocationSchema: z.ZodObject<{
    parentId: z.ZodNullable<z.ZodString>;
    sortOrder: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export type MoveWarehouseLocationInput = z.infer<typeof MoveWarehouseLocationSchema>;
export declare const BlockWarehouseLocationSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type BlockWarehouseLocationInput = z.infer<typeof BlockWarehouseLocationSchema>;
export declare const DeactivateWarehouseLocationQuerySchema: z.ZodObject<{
    cascade: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
}, z.core.$strip>;
export type DeactivateWarehouseLocationQuery = z.infer<typeof DeactivateWarehouseLocationQuerySchema>;
export declare const ChangeWarehouseLocationBarcodeSchema: z.ZodObject<{
    barcode: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ChangeWarehouseLocationBarcodeInput = z.infer<typeof ChangeWarehouseLocationBarcodeSchema>;
/** One request builds a cross-product branch: every node of a level gets `count` children of the next. */
export declare const BulkCreateWarehouseLocationsSchema: z.ZodObject<{
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    levels: z.ZodArray<z.ZodObject<{
        type: z.ZodEnum<{
            area: "area";
            zone: "zone";
            dock: "dock";
            aisle: "aisle";
            rack: "rack";
            bay: "bay";
            level: "level";
            shelf: "shelf";
            bin: "bin";
            virtual_bin: "virtual_bin";
        }>;
        prefix: z.ZodString;
        start: z.ZodNumber;
        count: z.ZodNumber;
        pad: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>>;
    purpose: z.ZodOptional<z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>>;
    dryRun: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export type BulkCreateWarehouseLocationsInput = z.infer<typeof BulkCreateWarehouseLocationsSchema>;
export declare const BulkCreateWarehouseLocationsResultSchema: z.ZodObject<{
    dryRun: z.ZodBoolean;
    total: z.ZodNumber;
    countsByType: z.ZodRecord<z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>, z.ZodNumber>;
    sampleFullCodes: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type BulkCreateWarehouseLocationsResult = z.infer<typeof BulkCreateWarehouseLocationsResultSchema>;
export declare const WarehouseLocationDtoSchema: z.ZodObject<{
    blockedReason: z.ZodNullable<z.ZodString>;
    blockedAt: z.ZodNullable<z.ZodString>;
    effectiveIsBlocked: z.ZodBoolean;
    hasChildren: z.ZodBoolean;
    width: z.ZodNullable<z.ZodString>;
    height: z.ZodNullable<z.ZodString>;
    depth: z.ZodNullable<z.ZodString>;
    maxWeight: z.ZodNullable<z.ZodString>;
    maxVolume: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    isStockable: z.ZodBoolean;
    isPickable: z.ZodBoolean;
    isReceivable: z.ZodBoolean;
    isActive: z.ZodBoolean;
    isBlocked: z.ZodBoolean;
    id: z.ZodString;
    warehouseId: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    code: z.ZodString;
    fullCode: z.ZodString;
    name: z.ZodString;
    type: z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>;
    purpose: z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>;
    treeDepth: z.ZodNumber;
    barcode: z.ZodNullable<z.ZodString>;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
export type WarehouseLocationDto = z.infer<typeof WarehouseLocationDtoSchema>;
export declare const WarehouseLocationPathItemSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    type: z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>;
}, z.core.$strip>;
export declare const WarehouseLocationDetailDtoSchema: z.ZodObject<{
    blockedReason: z.ZodNullable<z.ZodString>;
    blockedAt: z.ZodNullable<z.ZodString>;
    effectiveIsBlocked: z.ZodBoolean;
    hasChildren: z.ZodBoolean;
    width: z.ZodNullable<z.ZodString>;
    height: z.ZodNullable<z.ZodString>;
    depth: z.ZodNullable<z.ZodString>;
    maxWeight: z.ZodNullable<z.ZodString>;
    maxVolume: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    isStockable: z.ZodBoolean;
    isPickable: z.ZodBoolean;
    isReceivable: z.ZodBoolean;
    isActive: z.ZodBoolean;
    isBlocked: z.ZodBoolean;
    id: z.ZodString;
    warehouseId: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    code: z.ZodString;
    fullCode: z.ZodString;
    name: z.ZodString;
    type: z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>;
    purpose: z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>;
    treeDepth: z.ZodNumber;
    barcode: z.ZodNullable<z.ZodString>;
    sortOrder: z.ZodNumber;
    path: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        type: z.ZodEnum<{
            area: "area";
            zone: "zone";
            dock: "dock";
            aisle: "aisle";
            rack: "rack";
            bay: "bay";
            level: "level";
            shelf: "shelf";
            bin: "bin";
            virtual_bin: "virtual_bin";
        }>;
    }, z.core.$strip>>;
    warehouse: z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        type: z.ZodEnum<{
            physical: "physical";
            virtual: "virtual";
        }>;
        isActive: z.ZodBoolean;
    }, z.core.$strip>;
}, z.core.$strip>;
export type WarehouseLocationDetailDto = z.infer<typeof WarehouseLocationDetailDtoSchema>;
export declare const WarehouseLocationListItemDtoSchema: z.ZodObject<{
    effectiveIsBlocked: z.ZodBoolean;
    updatedAt: z.ZodString;
    isStockable: z.ZodBoolean;
    isPickable: z.ZodBoolean;
    isReceivable: z.ZodBoolean;
    isActive: z.ZodBoolean;
    isBlocked: z.ZodBoolean;
    id: z.ZodString;
    warehouseId: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    code: z.ZodString;
    fullCode: z.ZodString;
    name: z.ZodString;
    type: z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>;
    purpose: z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>;
    treeDepth: z.ZodNumber;
    barcode: z.ZodNullable<z.ZodString>;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
export type WarehouseLocationListItemDto = z.infer<typeof WarehouseLocationListItemDtoSchema>;
export declare const DeleteWarehouseLocationResultSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteWarehouseLocationResult = z.infer<typeof DeleteWarehouseLocationResultSchema>;
export declare const WarehouseLocationOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    warehouseId: z.ZodOptional<z.ZodString>;
    parentId: z.ZodOptional<z.ZodString>;
    rootOnly: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    type: z.ZodOptional<z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>>;
    purpose: z.ZodOptional<z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>>;
    isStockable: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    isPickable: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    isReceivable: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    isActive: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    isBlocked: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    usable: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
}, z.core.$strip>;
export type WarehouseLocationOffsetListQuery = z.infer<typeof WarehouseLocationOffsetListQuerySchema>;
export declare const WarehouseLocationOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        effectiveIsBlocked: z.ZodBoolean;
        updatedAt: z.ZodString;
        isStockable: z.ZodBoolean;
        isPickable: z.ZodBoolean;
        isReceivable: z.ZodBoolean;
        isActive: z.ZodBoolean;
        isBlocked: z.ZodBoolean;
        id: z.ZodString;
        warehouseId: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        code: z.ZodString;
        fullCode: z.ZodString;
        name: z.ZodString;
        type: z.ZodEnum<{
            area: "area";
            zone: "zone";
            dock: "dock";
            aisle: "aisle";
            rack: "rack";
            bay: "bay";
            level: "level";
            shelf: "shelf";
            bin: "bin";
            virtual_bin: "virtual_bin";
        }>;
        purpose: z.ZodEnum<{
            storage: "storage";
            receiving: "receiving";
            picking: "picking";
            shipping: "shipping";
            staging: "staging";
            quarantine: "quarantine";
            in_transit: "in_transit";
            production: "production";
        }>;
        treeDepth: z.ZodNumber;
        barcode: z.ZodNullable<z.ZodString>;
        sortOrder: z.ZodNumber;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type WarehouseLocationOffsetListResponse = z.infer<typeof WarehouseLocationOffsetListResponseSchema>;
export declare const WarehouseLocationOptionListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    warehouseId: z.ZodOptional<z.ZodString>;
    purpose: z.ZodOptional<z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>>;
    stockableOnly: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    containerOnly: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    pickableOnly: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    receivableOnly: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    usableOnly: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    cursor: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type WarehouseLocationOptionListQuery = z.infer<typeof WarehouseLocationOptionListQuerySchema>;
export declare const WarehouseLocationOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export type WarehouseLocationOptionCursor = z.infer<typeof WarehouseLocationOptionCursorSchema>;
/**
 * Flat list for a warehouse (or the subtree under `parentId`). Clients nest it by parentId;
 * siblings arrive ordered by sortOrder then code.
 */
export declare const WarehouseLocationTreeQuerySchema: z.ZodObject<{
    parentId: z.ZodOptional<z.ZodString>;
    depth: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    includeInactive: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
}, z.core.$strip>;
export type WarehouseLocationTreeQuery = z.infer<typeof WarehouseLocationTreeQuerySchema>;
export declare const WarehouseLocationTreeNodeSchema: z.ZodObject<{
    id: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    code: z.ZodString;
    fullCode: z.ZodString;
    name: z.ZodString;
    type: z.ZodEnum<{
        area: "area";
        zone: "zone";
        dock: "dock";
        aisle: "aisle";
        rack: "rack";
        bay: "bay";
        level: "level";
        shelf: "shelf";
        bin: "bin";
        virtual_bin: "virtual_bin";
    }>;
    purpose: z.ZodEnum<{
        storage: "storage";
        receiving: "receiving";
        picking: "picking";
        shipping: "shipping";
        staging: "staging";
        quarantine: "quarantine";
        in_transit: "in_transit";
        production: "production";
    }>;
    treeDepth: z.ZodNumber;
    sortOrder: z.ZodNumber;
    isStockable: z.ZodBoolean;
    isActive: z.ZodBoolean;
    isBlocked: z.ZodBoolean;
    hasChildren: z.ZodBoolean;
}, z.core.$strip>;
export declare const WarehouseLocationTreeResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        code: z.ZodString;
        fullCode: z.ZodString;
        name: z.ZodString;
        type: z.ZodEnum<{
            area: "area";
            zone: "zone";
            dock: "dock";
            aisle: "aisle";
            rack: "rack";
            bay: "bay";
            level: "level";
            shelf: "shelf";
            bin: "bin";
            virtual_bin: "virtual_bin";
        }>;
        purpose: z.ZodEnum<{
            storage: "storage";
            receiving: "receiving";
            picking: "picking";
            shipping: "shipping";
            staging: "staging";
            quarantine: "quarantine";
            in_transit: "in_transit";
            production: "production";
        }>;
        treeDepth: z.ZodNumber;
        sortOrder: z.ZodNumber;
        isStockable: z.ZodBoolean;
        isActive: z.ZodBoolean;
        isBlocked: z.ZodBoolean;
        hasChildren: z.ZodBoolean;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type WarehouseLocationTreeResponse = z.infer<typeof WarehouseLocationTreeResponseSchema>;
/** Scan lookup: a barcode, or a full code inside a warehouse. */
export declare const WarehouseLocationLookupQuerySchema: z.ZodObject<{
    barcode: z.ZodOptional<z.ZodString>;
    warehouseId: z.ZodOptional<z.ZodString>;
    fullCode: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type WarehouseLocationLookupQuery = z.infer<typeof WarehouseLocationLookupQuerySchema>;
export declare const WarehouseLocationNextCodeQuerySchema: z.ZodObject<{
    parentId: z.ZodOptional<z.ZodString>;
    prefix: z.ZodString;
    pad: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type WarehouseLocationNextCodeQuery = z.infer<typeof WarehouseLocationNextCodeQuerySchema>;
export declare const WarehouseLocationNextCodeResponseSchema: z.ZodObject<{
    code: z.ZodString;
}, z.core.$strip>;
export type WarehouseLocationNextCodeResponse = z.infer<typeof WarehouseLocationNextCodeResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map