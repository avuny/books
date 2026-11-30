import { z } from "@avuny/zod";
export declare const PartyTypeSchema: z.ZodEnum<{
    ORGANIZATION: "ORGANIZATION";
    PERSON: "PERSON";
}>;
export declare const PartySalutationSchema: z.ZodEnum<{
    OTHER: "OTHER";
    MR: "MR";
    MS: "MS";
    MRS: "MRS";
    DR: "DR";
    PROF: "PROF";
}>;
export declare const PartyRoleSchema: z.ZodEnum<{
    CUSTOMER: "CUSTOMER";
    VENDOR: "VENDOR";
}>;
export declare const PartyEmailInputSchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    email: z.ZodString;
    label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isPrimary: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export type PartyEmailInput = z.infer<typeof PartyEmailInputSchema>;
export declare const PartyPhoneInputSchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    phone: z.ZodString;
    label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isPrimary: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export type PartyPhoneInput = z.infer<typeof PartyPhoneInputSchema>;
export declare const PartyAddressInputSchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    addressLine1: z.ZodString;
    addressLine2: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    city: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    state: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    postalCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isPrimary: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export type PartyAddressInput = z.infer<typeof PartyAddressInputSchema>;
export declare const CreatePartyBaseSchema: z.ZodObject<{
    roles: z.ZodArray<z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>>;
    partyType: z.ZodEnum<{
        ORGANIZATION: "ORGANIZATION";
        PERSON: "PERSON";
    }>;
    salutation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        MR: "MR";
        MS: "MS";
        MRS: "MRS";
        DR: "DR";
        PROF: "PROF";
    }>>>;
    displayName: z.ZodString;
    legalName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    taxNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    website: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    emails: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        email: z.ZodString;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    phones: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        phone: z.ZodString;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    addresses: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        addressLine1: z.ZodString;
        addressLine2: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        city: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        state: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        postalCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export declare const CreatePartySchema: z.ZodObject<{
    roles: z.ZodArray<z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>>;
    partyType: z.ZodEnum<{
        ORGANIZATION: "ORGANIZATION";
        PERSON: "PERSON";
    }>;
    salutation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        MR: "MR";
        MS: "MS";
        MRS: "MRS";
        DR: "DR";
        PROF: "PROF";
    }>>>;
    displayName: z.ZodString;
    legalName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    taxNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    website: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    emails: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        email: z.ZodString;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    phones: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        phone: z.ZodString;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    addresses: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        addressLine1: z.ZodString;
        addressLine2: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        city: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        state: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        postalCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type CreatePartyInput = z.infer<typeof CreatePartySchema>;
export declare const PartyEmailUpdateEntrySchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    email: z.ZodString;
    label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isPrimary: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export declare const PartyPhoneUpdateEntrySchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    phone: z.ZodString;
    label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isPrimary: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export declare const PartyAddressUpdateEntrySchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    addressLine1: z.ZodString;
    addressLine2: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    city: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    state: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    postalCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isPrimary: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
/**
 * UpdatePartySchema — PATCH body.
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * Collections (emails, phones, addresses): when supplied, the array is the COMPLETE
 * replacement for that collection.
 *   - omitted           → collection unchanged
 *   - []                → every entry removed
 *   - non-empty array   → the stored set becomes exactly this array
 * An entry with an `id` keeps that row (the id must belong to this party);
 * an entry without `id` is inserted; stored rows whose id is absent are deleted.
 * A non-empty array must contain exactly one `isPrimary: true`; ids must not repeat.
 */
export declare const UpdatePartyBaseSchema: z.ZodObject<{
    displayName: z.ZodOptional<z.ZodString>;
    salutation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        MR: "MR";
        MS: "MS";
        MRS: "MRS";
        DR: "DR";
        PROF: "PROF";
    }>>>;
    legalName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    taxNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    website: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    emails: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        email: z.ZodString;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    phones: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        phone: z.ZodString;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    addresses: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        addressLine1: z.ZodString;
        addressLine2: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        city: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        state: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        postalCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export declare const UpdatePartySchema: z.ZodObject<{
    displayName: z.ZodOptional<z.ZodString>;
    salutation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        MR: "MR";
        MS: "MS";
        MRS: "MRS";
        DR: "DR";
        PROF: "PROF";
    }>>>;
    legalName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    taxNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    website: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    emails: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        email: z.ZodString;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    phones: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        phone: z.ZodString;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    addresses: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        label: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        addressLine1: z.ZodString;
        addressLine2: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        city: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        state: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        postalCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isPrimary: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdatePartyInput = z.infer<typeof UpdatePartySchema>;
export declare const PartyRoleQuerySchema: z.ZodObject<{
    role: z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>;
}, z.core.$strip>;
export type PartyRoleQuery = z.infer<typeof PartyRoleQuerySchema>;
export declare const AddPartyRoleSchema: z.ZodObject<{
    role: z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>;
}, z.core.$strip>;
export type AddPartyRoleInput = z.infer<typeof AddPartyRoleSchema>;
export declare const PartyRoleParamSchema: z.ZodObject<{
    partyId: z.ZodString;
    role: z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>;
}, z.core.$strip>;
export type PartyRoleParam = z.infer<typeof PartyRoleParamSchema>;
export declare const PartyParamSchema: z.ZodObject<{
    partyId: z.ZodString;
}, z.core.$strip>;
export type PartyParam = z.infer<typeof PartyParamSchema>;
export declare const PartyOffsetListQuerySchema: z.ZodObject<{
    role: z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>;
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<string | undefined, string | undefined>>;
    isActive: z.ZodPipe<z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>, z.ZodTransform<boolean, boolean | undefined>>;
}, z.core.$strip>;
export type PartyOffsetListQuery = z.infer<typeof PartyOffsetListQuerySchema>;
export declare const PartyOptionListQuerySchema: z.ZodObject<{
    role: z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
    search: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<string | undefined, string | undefined>>;
}, z.core.$strip>;
export type PartyOptionListQuery = z.infer<typeof PartyOptionListQuerySchema>;
export declare const PartyOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export type PartyOptionCursor = z.infer<typeof PartyOptionCursorSchema>;
export declare const PartyRoleDtoSchema: z.ZodObject<{
    role: z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>;
    isActive: z.ZodBoolean;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type PartyRoleDto = z.infer<typeof PartyRoleDtoSchema>;
export declare const PartyEmailDtoSchema: z.ZodObject<{
    id: z.ZodString;
    email: z.ZodString;
    label: z.ZodNullable<z.ZodString>;
    isPrimary: z.ZodBoolean;
}, z.core.$strip>;
export type PartyEmailDto = z.infer<typeof PartyEmailDtoSchema>;
export declare const PartyPhoneDtoSchema: z.ZodObject<{
    id: z.ZodString;
    phone: z.ZodString;
    label: z.ZodNullable<z.ZodString>;
    isPrimary: z.ZodBoolean;
}, z.core.$strip>;
export type PartyPhoneDto = z.infer<typeof PartyPhoneDtoSchema>;
export declare const PartyAddressDtoSchema: z.ZodObject<{
    id: z.ZodString;
    label: z.ZodNullable<z.ZodString>;
    addressLine1: z.ZodString;
    addressLine2: z.ZodNullable<z.ZodString>;
    city: z.ZodNullable<z.ZodString>;
    state: z.ZodNullable<z.ZodString>;
    postalCode: z.ZodNullable<z.ZodString>;
    countryCode: z.ZodNullable<z.ZodString>;
    isPrimary: z.ZodBoolean;
}, z.core.$strip>;
export type PartyAddressDto = z.infer<typeof PartyAddressDtoSchema>;
export declare const PartyDtoSchema: z.ZodObject<{
    id: z.ZodString;
    partyType: z.ZodEnum<{
        ORGANIZATION: "ORGANIZATION";
        PERSON: "PERSON";
    }>;
    salutation: z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        MR: "MR";
        MS: "MS";
        MRS: "MRS";
        DR: "DR";
        PROF: "PROF";
    }>>;
    displayName: z.ZodString;
    legalName: z.ZodNullable<z.ZodString>;
    taxNumber: z.ZodNullable<z.ZodString>;
    website: z.ZodNullable<z.ZodString>;
    notes: z.ZodNullable<z.ZodString>;
    roles: z.ZodArray<z.ZodObject<{
        role: z.ZodEnum<{
            CUSTOMER: "CUSTOMER";
            VENDOR: "VENDOR";
        }>;
        isActive: z.ZodBoolean;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    emails: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodString;
        label: z.ZodNullable<z.ZodString>;
        isPrimary: z.ZodBoolean;
    }, z.core.$strip>>;
    phones: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        phone: z.ZodString;
        label: z.ZodNullable<z.ZodString>;
        isPrimary: z.ZodBoolean;
    }, z.core.$strip>>;
    addresses: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        label: z.ZodNullable<z.ZodString>;
        addressLine1: z.ZodString;
        addressLine2: z.ZodNullable<z.ZodString>;
        city: z.ZodNullable<z.ZodString>;
        state: z.ZodNullable<z.ZodString>;
        postalCode: z.ZodNullable<z.ZodString>;
        countryCode: z.ZodNullable<z.ZodString>;
        isPrimary: z.ZodBoolean;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type PartyDto = z.infer<typeof PartyDtoSchema>;
export declare const PartyListItemRoleDtoSchema: z.ZodObject<{
    role: z.ZodEnum<{
        CUSTOMER: "CUSTOMER";
        VENDOR: "VENDOR";
    }>;
    isActive: z.ZodBoolean;
}, z.core.$strip>;
export type PartyListItemRoleDto = z.infer<typeof PartyListItemRoleDtoSchema>;
export declare const PartyListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    displayName: z.ZodString;
    partyType: z.ZodEnum<{
        ORGANIZATION: "ORGANIZATION";
        PERSON: "PERSON";
    }>;
    primaryEmail: z.ZodNullable<z.ZodString>;
    primaryPhone: z.ZodNullable<z.ZodString>;
    roles: z.ZodArray<z.ZodObject<{
        role: z.ZodEnum<{
            CUSTOMER: "CUSTOMER";
            VENDOR: "VENDOR";
        }>;
        isActive: z.ZodBoolean;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type PartyListItemDto = z.infer<typeof PartyListItemDtoSchema>;
export declare const PartyOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        displayName: z.ZodString;
        partyType: z.ZodEnum<{
            ORGANIZATION: "ORGANIZATION";
            PERSON: "PERSON";
        }>;
        primaryEmail: z.ZodNullable<z.ZodString>;
        primaryPhone: z.ZodNullable<z.ZodString>;
        roles: z.ZodArray<z.ZodObject<{
            role: z.ZodEnum<{
                CUSTOMER: "CUSTOMER";
                VENDOR: "VENDOR";
            }>;
            isActive: z.ZodBoolean;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type PartyOffsetListResponse = z.infer<typeof PartyOffsetListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map