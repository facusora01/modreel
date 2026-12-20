package com.babyneeds.film.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.ModifyConstant;

/** For the film a print lasts a minute instead of 15 seconds, so the farmer finds the whole trail. */
@Mixin(targets = "com.babyneeds.MudPrints$Print", remap = false)
public class MudPrintMixin {
    @ModifyConstant(method = "<init>", constant = @Constant(intValue = 300))
    private int babyneeds_film$lifetime(int ticks) {
        return 1200;
    }
}
