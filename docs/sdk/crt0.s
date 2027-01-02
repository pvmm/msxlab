    .module crt0
    .globl _main
    .globl l__DATA
    .globl s__DATA
    .globl l__INITIALIZER
    .globl s__INITIALIZED
    .globl s__INITIALIZER

    .area _HEADER (ABS)
    .org 0x4000
    .db 0x41, 0x42
    .dw init
    .dw 0x0000, 0x0000, 0x0000
    .dw 0x0000, 0x0000, 0x0000

    .area _HOME
    .area _CODE
    .area _INITIALIZER
    .area _GSINIT
    .area _GSFINAL
    .area _DATA
    .area _INITIALIZED
    .area _BSEG
    .area _BSS
    .area _HEAP

    .area _CODE
init:
    di
    ld sp, #0xF380
    ; Zero uninitialized RAM (_DATA)
    ld bc, #l__DATA
    ld a, b
    or c
    jr z, skip_zero
    ld hl, #s__DATA
    ld (hl), #0x00
    dec bc
    ld a, b
    or c
    jr z, skip_zero
    ld de, #s__DATA + 1
    ldir
skip_zero:
    ; Copy initialized globals from ROM (_INITIALIZER) to RAM (_INITIALIZED)
    ld bc, #l__INITIALIZER
    ld a, b
    or c
    jr z, skip_init
    ld hl, #s__INITIALIZER
    ld de, #s__INITIALIZED
    ldir
skip_init:
    ei
    call gsinit
    call _main
halt_loop:
    halt
    jr halt_loop

    .area _GSINIT
gsinit:
    .area _GSFINAL
    ret

    .area _CODE
; All MSX BIOS wrappers follow SDCC 4.x __sdcccall(1) ABI.
; Functions with stack args must perform callee-cleanup before returning.

_bios_cls::
    push ix
    xor a
    call 0x00C3
    pop ix
    ret

_bios_chgmod::
    push ix
    call 0x005F
    pop ix
    ret

_bios_color::
    ld (0xF3E9), a
    ld a, l
    ld (0xF3EA), a
    ld hl, #2
    add hl, sp
    ld a, (hl)
    ld (0xF3EB), a
    push ix
    call 0x0062
    pop ix
    pop hl
    inc sp
    jp (hl)

_bios_chput::
    push ix
    call 0x00A2
    pop ix
    ret

_bios_posit::
    ld h, a
    push ix
    call 0x00C6
    pop ix
    ret

_msx_print::
    push ix
msx_print_loop:
    ld a, (hl)
    or a
    jr z, msx_print_done
    call 0x00A2
    inc hl
    jr msx_print_loop
msx_print_done:
    pop ix
    ret

_msx_print_hex8::
    push ix
    push af
    rrca
    rrca
    rrca
    rrca
    call msx_hex_nibble
    pop af
    call msx_hex_nibble
    pop ix
    ret
msx_hex_nibble:
    and #0x0F
    add a, #0x30
    cp #0x3A
    jr c, msx_hex_emit
    add a, #0x07
msx_hex_emit:
    jp 0x00A2

_msx_debug_send::
    ; HL = address to send to OpenMSX debug device
    ld   c, #0x2E
    ld   a, #1
    out  (c), a
    ld   c, #0x2F
    ld   a, l
    out  (c), a
    ld   a, h
    out  (c), a
    ret

_msx_print_u16::
    ; HL = value
    push ix
    ld b, #0
    ld de, #10000
    call msx_div_digit
    ld de, #1000
    call msx_div_digit
    ld de, #100
    call msx_div_digit
    ld de, #10
    call msx_div_digit
    ld a, l
    add a, #0x30
    call 0x00A2
    pop ix
    ret
msx_div_digit:
    xor a
msx_div_sub:
    or a
    sbc hl, de
    jr c, msx_div_add
    inc a
    jr msx_div_sub
msx_div_add:
    add hl, de
    or a
    jr nz, msx_div_show
    bit 0, b
    ret z
msx_div_show:
    set 0, b
    add a, #0x30
    call 0x00A2
    ret

_bios_beep::
    push ix
    call 0x00C0
    pop ix
    ret

_bios_gicini::
    push ix
    call 0x0090
    pop ix
    ret

_bios_wrtpsg::
    ; A = reg, L = val -> BIOS expects A = reg, E = val
    ld e, l
    push ix
    call 0x0093
    pop ix
    ret

_bios_rdpsg::
    push ix
    call 0x0096
    pop ix
    ret

_msx_wait_vblank::
    halt
    ret

_msx_machine::
    ld a, (0x002D)
    ret

_bios_gtstck::
    push ix
    call 0x00D5
    pop ix
    ret

_bios_gttrig::
    push ix
    call 0x00D8
    pop ix
    ret

_bios_chget::
    push ix
    call 0x009F
    pop ix
    ret

_bios_chsns::
    push ix
    call 0x009C
    pop ix
    ld a, #0
    ret z
    inc a
    ret

_bios_snsmat::
    push ix
    call 0x0141
    pop ix
    ret

_bios_kilbuf::
    push ix
    call 0x0156
    pop ix
    ret

_bios_wrtvrm::
    ; HL = addr, (sp+2) = val (1 byte, callee-cleanup)
    ex de, hl
    ld hl, #2
    add hl, sp
    ld a, (hl)
    ex de, hl
    push ix
    call 0x004D
    pop ix
    pop hl
    inc sp
    jp (hl)

_vdp_poke::
    ; __sdcccall(1): HL = addr, (sp+2) = val (callee-cleanup)
    ld   a, h
    rlca
    rlca
    and  #0x03
    ld   b, a                   ; B = R#14 bank (addr >> 14)
    ld   e, l                   ; E = addr low
    ld   a, h
    and  #0x3F
    or   #0x40
    ld   d, a                   ; D = addr mid | 0x40 (write)
    ld   hl, #2
    add  hl, sp
    ld   l, (hl)                ; L = val
    ld   a, (0x0007)            ; BIOS VDP_DW (0x98)
    ld   c, a
    inc  c                      ; C = 0x99 (control)
    di
    out  (c), b
    ld   a, #0x8E               ; R#14 = bank
    nop
    out  (c), a
    out  (c), e                 ; low address
    nop
    out  (c), d                 ; high address | write bit
    dec  c                      ; C = 0x98 (VRAM data)
    nop
    out  (c), l
    inc  c                      ; C = 0x99 (restore R#14 = 0)
    xor  a
    out  (c), a
    ld   a, #0x8E
    nop
    out  (c), a
    ei
    pop  hl
    inc  sp
    jp   (hl)

_bios_rdvrm::
    push ix
    call 0x004A
    pop ix
    ret

_bios_filvrm::
    ; HL = addr, DE = len, (sp+2) = val (1 byte, callee-cleanup)
    ld b, d
    ld c, e
    push hl
    ld hl, #4
    add hl, sp
    ld a, (hl)
    pop hl
    push ix
    call 0x0056
    pop ix
    pop hl
    inc sp
    jp (hl)

_bios_ldirvm::
    ; HL = vram_dst, DE = ram_src, (sp+2) = len (2 bytes, callee-cleanup)
    push ix
    ld ix, #0
    add ix, sp
    ld c, 4(ix)
    ld b, 5(ix)
    ex de, hl
    call 0x005C
    pop ix
    pop hl
    inc sp
    inc sp
    jp (hl)

_bios_wrtvdp::
    ; A = reg, L = val -> BIOS expects B = val, C = reg
    ld c, a
    ld b, l
    push ix
    call 0x0047
    pop ix
    ret

; --- Sprites (TMS9918A hardware planes 0-31) ---

_msx_sprite_clear::
    push ix
    call 0x0069         ; CLRSPR
    pop ix
    ret

_msx_sprite_mode::
    ; A = mode (bits 0-1: 0=8x8, 1=8x8 mag, 2=16x16, 3=16x16 mag)
    and #0x03
    ld b, a
    ld a, (0xF3E0)      ; RG1SAV
    and #0xFC
    or b
    ld b, a
    ld c, #1            ; VDP R#1
    push ix
    call 0x0047         ; WRTVDP (updates RG1SAV)
    pop ix
    ret

_msx_sprite_pattern::
    ; A = pattern id, DE = RAM/ROM src (8 bytes for 8x8, 32 bytes for 16x16)
    push de
    push ix
    call 0x0084         ; CALPAT: A = id -> HL = VRAM dst
    pop ix
    pop de              ; DE = src
    ex de, hl           ; HL = src, DE = VRAM dst
    ld bc, #8
    ld a, (0xF3E0)      ; RG1SAV bit 1 = 16x16 sprite mode
    and #0x02
    jr z, msx_sp_copy
    ld c, #32
msx_sp_copy:
    push ix
    call 0x005C         ; LDIRVM: HL=src, DE=VRAM dst, BC=len
    pop ix
    ret

_msx_sprite_put::
    ; A = plane, L = x, (sp+2) = y, (sp+3) = pattern, (sp+4) = color
    push ix
    ld ix, #0
    add ix, sp          ; IX+2=ret, IX+4=y, IX+5=pattern, IX+6=color
    ld d, l             ; save x in D
    push de
    call 0x0087         ; CALATR: A = plane -> HL = SAT VRAM addr
    pop de              ; D = x
    ld a, 4(ix)         ; y
    dec a               ; TMS9918A displays sprites at Y+1
    cp #0xD0            ; avoid accidental 0xD0 list terminator
    jr nz, msx_sp_y_ok
    inc a               ; 0xD0 -> 0xD1
msx_sp_y_ok:
    ld e, a             ; E = y_hw, D = x
    ld a, 5(ix)         ; pattern
    ld c, a
    ld a, (0xF3E0)      ; RG1SAV bit 1 = 16x16 sprite mode
    and #0x02
    ld a, c
    jr z, msx_sp_pat_ok
    add a, a            ; 16x16 SAT uses pattern index * 4
    add a, a
msx_sp_pat_ok:
    ld c, a             ; C = pat_hw
    ld b, 6(ix)         ; B = color (may include SPRITE_EC bit 7)
    push bc             ; [pat_hw, color]
    push de             ; [y_hw, x] -> SP = [y_hw, x, pat_hw, color]
    ex de, hl           ; DE = SAT VRAM addr
    ld hl, #0
    add hl, sp          ; HL = stack buffer
    ld bc, #4
    call 0x005C         ; LDIRVM
    pop hl              ; discard DE
    pop hl              ; discard BC
    pop ix
    pop hl              ; return address
    inc sp              ; callee cleanup: y
    inc sp              ; callee cleanup: pattern
    inc sp              ; callee cleanup: color
    jp (hl)

_msx_sprite_hide::
    ; A = plane (writes 0xD1 to Y so higher planes remain visible)
    push ix
    call 0x0087         ; CALATR: A = plane -> HL = SAT VRAM addr
    ld a, #0xD1
    call 0x004D         ; WRTVRM
    pop ix
    ret

_msx_sprite_collision::
    ld a, (0xF3E7)      ; STATFL (VDP S#0 mirror)
    and #0x20           ; bit 5 = sprite coincidence
    ret z
    ld a, #1
    ret

_msx_sprite_fifth::
    ; MSX1 (TMS9918A) only: returns 5th-sprite plane (0-31) or SPRITE_NONE (0xFF)
    ld a, (0xF3E7)      ; STATFL (VDP S#0 mirror)
    bit 6, a            ; bit 6 = 5S (>4 sprites on a scanline)
    jr z, msx_sf_none
    and #0x1F           ; FS4..FS0 = offending sprite plane
    ret
msx_sf_none:
    ld a, #0xFF
    ret

; --- Tile / Character Pattern Redefinition ---

_msx_pattern_base::
    ld hl, (0xF924)     ; CGPBAS
    ret

_msx_tile_pattern::
    ; A = ch, DE = 8-byte pattern pointer
    ld l, a
    ld h, #0
    add hl, hl
    add hl, hl
    add hl, hl          ; HL = ch * 8
    ld bc, (0xF924)     ; CGPBAS
    add hl, bc          ; HL = VRAM dst
    ex de, hl           ; HL = src, DE = VRAM dst
    ld bc, #8
    push ix
    call 0x005C         ; LDIRVM
    pop ix
    ret

_msx_tile_patterns::
    ; A = first_ch, DE = count, (sp+2..3) = data pointer
    ld l, a
    ld h, #0
    add hl, hl
    add hl, hl
    add hl, hl          ; HL = first_ch * 8
    ld bc, (0xF924)     ; CGPBAS
    add hl, bc          ; HL = VRAM dst
    ex de, hl           ; DE = VRAM dst, HL = count
    add hl, hl
    add hl, hl
    add hl, hl          ; HL = count * 8
    ld b, h
    ld c, l             ; BC = byte count
    push ix
    ld ix, #0
    add ix, sp          ; IX+4=data_lo, IX+5=data_hi
    ld a, b
    or c
    jr z, msx_tp_done
    ld l, 4(ix)
    ld h, 5(ix)         ; HL = src
    call 0x005C         ; LDIRVM
msx_tp_done:
    pop ix
    pop hl              ; return address
    inc sp              ; callee cleanup: data (2 bytes)
    inc sp
    jp (hl)

_msx_tile_pattern_bank::
    ; A = bank (0-2 or 0xFF for all 3), L = ch, (sp+2..3) = data
    ld bc, (0xF924)     ; CGPBAS
    jr msx_write_bank_8

_msx_tile_color_bank::
    ; A = bank (0-2 or 0xFF for all 3), L = ch, (sp+2..3) = colors
    ld bc, (0xF3C9)     ; GRPCOL
msx_write_bank_8:
    push ix
    ld ix, #0
    add ix, sp          ; IX+4=src_lo, IX+5=src_hi
    ld h, #0
    add hl, hl
    add hl, hl
    add hl, hl          ; HL = ch * 8
    add hl, bc          ; HL = base + ch * 8
    ex de, hl           ; DE = bank 0 VRAM dst
    cp #0xFF
    jr z, msx_wb8_all
    and #0x03
    rlca
    rlca
    rlca                ; bank * 8 added to D (+bank * 0x0800)
    add a, d
    ld d, a
    ld l, 4(ix)
    ld h, 5(ix)
    ld bc, #8
    push ix
    call 0x005C         ; LDIRVM
    pop ix
    jr msx_wb8_done
msx_wb8_all:
    ld b, #3
msx_wb8_loop:
    push bc
    push de
    ld l, 4(ix)
    ld h, 5(ix)
    ld bc, #8
    push ix
    call 0x005C         ; LDIRVM
    pop ix
    pop de
    ld a, d
    add a, #0x08
    ld d, a
    pop bc
    djnz msx_wb8_loop
msx_wb8_done:
    pop ix
    pop hl              ; return address
    inc sp              ; callee cleanup: data (2 bytes)
    inc sp
    jp (hl)

_msx_tile_color_group::
    ; A = group (0-31, ch >> 3), L = fg, (sp+2) = bg (1 byte)
    ld e, a
    ld a, l
    and #0x0F
    rlca
    rlca
    rlca
    rlca
    ld b, a             ; B = fg << 4
    ld hl, #2
    add hl, sp
    ld a, (hl)
    and #0x0F
    or b                ; A = (fg << 4) | bg
    ld hl, (0xF3BF)     ; T32COL
    ld d, #0
    add hl, de          ; HL = T32COL + group
    push ix
    call 0x004D         ; WRTVRM
    pop ix
    pop hl              ; return address
    inc sp              ; callee cleanup: bg (1 byte)
    jp (hl)

; --- VBLANK Interrupt Hook (chains MSX BIOS H.TIMI at 0xFD9F) ---

_msx_vblank_set::
    ; HL = callback pointer (C function or Z80 asm routine, NULL clears hook)
    ld a, h
    or l
    jr z, _msx_vblank_clear
    di
    ld (msx_vblank_cb), hl
    ld a, (msx_vblank_installed)
    or a
    jr nz, msx_vb_done
    ; Save original 5-byte H.TIMI hook so we can chain and restore it cleanly
    ld hl, #0xFD9F
    ld de, #msx_vblank_old
    ld bc, #5
    ldir
    ; Patch H.TIMI (0xFD9F) with JP msx_vblank_isr
    ld hl, #msx_vblank_isr
    ld (0xFDA0), hl
    ld a, #0xC3         ; JP opcode
    ld (0xFD9F), a
    ld a, #1
    ld (msx_vblank_installed), a
msx_vb_done:
    ei
    ret

_msx_vblank_clear::
    di
    ld a, (msx_vblank_installed)
    or a
    jr z, msx_vb_clr_done
    ; Restore original 5-byte H.TIMI hook
    ld hl, #msx_vblank_old
    ld de, #0xFD9F
    ld bc, #5
    ldir
    xor a
    ld (msx_vblank_installed), a
    ld hl, #0
    ld (msx_vblank_cb), hl
msx_vb_clr_done:
    ei
    ret

msx_vblank_isr:
    ld hl, (msx_vblank_cb)
    ld a, h
    or l
    jr z, msx_vb_chain
    ; Preserve all main registers so both C and raw Z80 asm callbacks are safe
    push af
    push bc
    push de
    push hl
    push ix
    push iy
    ld de, #msx_vb_ret
    push de             ; Return address for indirect CALL (HL)
    jp (hl)
msx_vb_ret:
    pop iy
    pop ix
    pop hl
    pop de
    pop bc
    pop af
msx_vb_chain:
    jp msx_vblank_old   ; Execute original 5-byte H.TIMI hook in RAM

    .area _DATA
msx_vblank_cb:
    .ds 2
msx_vblank_old:
    .ds 5
msx_vblank_installed:
    .ds 1

