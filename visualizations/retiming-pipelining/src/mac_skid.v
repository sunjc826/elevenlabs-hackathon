// The stalling pipeline with a skid buffer on its output.
// en now starts at y_ready, a flop inside u_out, not at a port.
module mac_skid (
    input  wire        clk, rst,
    input  wire        in_valid,
    output wire        in_ready,
    input  wire [15:0] a, b, c, d,
    output wire        m_valid,
    input  wire        m_ready,
    output wire [32:0] m_data
);
    reg  [31:0] p, q;
    reg  [32:0] y;
    reg         v1, out_valid;
    wire        y_ready;

    skid #(.W(33)) u_out (
        .clk(clk), .rst(rst),
        .s_valid(out_valid), .s_data(y),      .s_ready(y_ready),
        .m_valid(m_valid),   .m_data(m_data), .m_ready(m_ready));

    wire en = y_ready | ~out_valid;
    assign in_ready = en;

    always @(posedge clk) if (en) begin
        p <= a * b;
        q <= c * d;
        y <= p + q;
    end

    always @(posedge clk)
        if (rst)     {out_valid, v1} <= 2'b00;
        else if (en) {out_valid, v1} <= {v1, in_valid};
endmodule
